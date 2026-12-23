import type { APIRoute } from 'astro';
import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { z } from 'zod';
import { getSupabaseServiceClient } from '../../../lib/supabaseServer';
import { getOwnSeller } from '../../../lib/sellerAuth';
import { preferencias, banco, dinero, diaAR, validar, ajustesBase } from '../../../lib/ahorro';
import { proveedores, procesar } from '../../../lib/pagosPro';
import { clearPriceCatalogCache } from '../../../lib/priceCatalog';
const id = z.string().uuid();
const nombre = z.string().trim().min(1).max(140);
const json = (x: any, status = 200) =>
  Response.json(x ?? { ok: true }, { status, headers: { 'Cache-Control': 'private, no-store' } });
const fail = (error: string, status = 400) => json({ error }, status);
async function read(q: any) {
  const { data, error } = await q;
  if (error) throw error;
  return data;
}
export const POST: APIRoute = async ({ request, params, locals }) => {
  const accion = params.accion!;
  const usuario = locals.user?.id;
  try {
    if (!import.meta.env.SUPABASE_SERVICE_ROLE_KEY) return fail('Servicio pendiente de configuración', 503);
    const db = getSupabaseServiceClient();
    const table = (name: string) => db.from('ah_' + name);
    if (accion === 'pago') {
      const canal = z.enum(['web', 'ios', 'android']).parse(new URL(request.url).searchParams.get('canal'));
      return (await procesar(db, canal, request)) ? json({ ok: true }) : fail('Pago no acreditado', 409);
    }
    if (!request.headers.get('content-type')?.startsWith('application/json')) return fail('Se espera JSON');
    const raw = await request.text();
    if (raw.length > 64000) return fail('Solicitud demasiado grande');
    const b = JSON.parse(raw);
    const vigentes = async () =>
      (await read(table('banco').select('id,datos,revision').eq('estado', 'vigente'))).filter(
        (x: any) => x.datos.fin >= diaAR(),
      );
    if (accion === 'bancos') return json(await vigentes());
    if (accion === 'pro') {
      const { mensual } = await read(table('config').select('mensual').single());
      return json({
        mensual,
        canales: Object.keys(proveedores),
        miembro: usuario
          ? await read(table('miembro').select('*').eq('usuario', usuario).maybeSingle())
          : null,
      });
    }
    if (accion === 'detalle') {
      const promo = id.parse(b.promo);
      const card = await read(
        db.rpc('promosapp_card_base', { p_ciudad: null }).eq('id', promo).maybeSingle(),
      );
      if (!card) return fail('La publicación ya no está disponible', 404);
      const comercio = card.seller.id;
      const ids = card.seller.campania?.sucursales ?? [];
      const [sucursales, perfil, seguido, bancos, verificado] = await Promise.all([
        ids.length
          ? read(
              table('sucursal')
                .select('id,direccion,lat,lon,ciudad(nombre)')
                .eq('comercio', comercio)
                .eq('activa', true)
                .in('id', ids),
            )
          : [],
        usuario ? read(table('perfil').select('ajustes').eq('usuario', usuario).maybeSingle()) : null,
        usuario
          ? read(
              table('seguir')
                .select('comercio')
                .eq('usuario', usuario)
                .eq('comercio', comercio)
                .maybeSingle(),
            )
          : null,
        vigentes(),
        read(table('verificado').select('verificado').eq('comercio', comercio).maybeSingle()),
      ]);
      return json({
        card,
        sucursales,
        medios: perfil?.ajustes.medios ?? [],
        seguido: !!seguido,
        bancos: bancos.map((x: any) => x.datos).filter((x: any) => x.promo === promo),
        verificado: !!verificado?.verificado,
      });
    }
    if (accion === 'evento') {
      const tipo = z.enum(['vista', 'ruta', 'compartir']).parse(b.tipo);
      const promo = id.parse(b.promo);
      const card = await read(
        db.rpc('promosapp_card_base', { p_ciudad: null }).select('id').eq('id', promo).maybeSingle(),
      );
      if (!card) return fail('Publicación inactiva');
      return json(await read(table('evento').insert({ usuario, promo, tipo })));
    }
    if (!usuario) return fail('Ingresá a tu cuenta', 401);
    if (accion === 'contratar' || accion === 'cancelar') {
      const canal = z.enum(['web', 'ios', 'android']).parse(b.canal);
      const gateway = proveedores[canal];
      if (!gateway) return fail('Contratación aún no habilitada en esta plataforma', 503);
      if (accion === 'cancelar') {
        await gateway.cancelar(usuario);
        await read(
          table('factura')
            .update({ estado: 'anulada' })
            .eq('usuario', usuario)
            .eq('proveedor', canal)
            .eq('estado', 'pendiente'),
        );
        return json(await read(table('miembro').update({ renovar: false }).eq('usuario', usuario)));
      }
      const { mensual } = await read(table('config').select('mensual').single());
      if (b.monto !== mensual) return fail('Cambió el precio. Actualizá la página.', 409);
      const factura = await read(
        table('factura').insert({ usuario, monto: mensual, proveedor: canal }).select('id').single(),
      );
      try {
        return json(await gateway.contratar(factura.id, usuario, mensual));
      } catch (e) {
        await table('factura').update({ estado: 'anulada' }).eq('id', factura.id).eq('estado', 'pendiente');
        throw e;
      }
    }
    if (['consultar', 'emitir', 'cotizar', 'confirmar'].includes(accion)) {
      if (!(await read(db.rpc('ah_limitar', { actor_id: usuario }))))
        return fail('Esperá un minuto para volver a intentar', 429);
      const emitir = accion === 'emitir';
      const caja = ['cotizar', 'confirmar'].includes(accion);
      const token = emitir
        ? randomBytes(32).toString('hex')
        : caja
          ? z
              .string()
              .regex(/^([0-9]{8}|[a-f0-9]{64})$/)
              .parse(b.codigo)
          : '';
      const pin = emitir ? randomInt(10000000, 100000000).toString() : token.length === 8 ? token : '';
      const hash = (s: string) =>
        s
          ? createHmac('sha256', import.meta.env.SUPABASE_SERVICE_ROLE_KEY)
              .update(s)
              .digest('hex')
          : null;
      const firma = (ahorro: number) =>
        hash(
          JSON.stringify([
            'cotizacion',
            usuario,
            token,
            b.compra,
            b.unidades ?? 1,
            b.sucursal || null,
            ahorro,
          ]),
        );
      if (accion === 'confirmar' && firma(b.ahorro) !== b.cotizacion)
        return fail('Volvé a calcular el descuento', 409);
      const { data, error } = await db.rpc('ah_canje', {
        actor: usuario,
        operacion: accion,
        oferta: caja ? null : id.parse(b.promo),
        secreto: hash(token.length === 64 ? token : ''),
        corto: hash(pin),
        importe: caja ? dinero.parse(b.compra) : null,
        esperado: accion === 'confirmar' ? dinero.parse(b.ahorro) : null,
        suc: b.sucursal ? id.parse(b.sucursal) : null,
        unidades: z
          .number()
          .int()
          .positive()
          .max(100000)
          .parse(b.unidades ?? 1),
      });
      if (error) return fail(error.code === 'P0001' ? error.message : 'No pudimos validar el beneficio', 409);
      if (accion === 'cotizar') return json({ ...data, cotizacion: firma(data.ahorro) });
      return json(emitir ? { ...data, token, pin } : data);
    }
    if (accion === 'perfil') {
      const propios = (t: string) =>
        table(t)
          .select(t === 'movimiento' ? 'id,fecha,local,categoria,promo,compra,ahorro,total' : '*')
          .eq('usuario', usuario);
      const [movimientos, facturas, perfil, seguidos, avisos] = await Promise.all([
        read(propios('movimiento').order('fecha', { ascending: false })),
        read(propios('factura').order('fecha', { ascending: false })),
        read(table('perfil').select('ajustes').eq('usuario', usuario).maybeSingle()),
        read(table('seguir').select('comercio,comercio_info:comercio(nombre)').eq('usuario', usuario)),
        read(propios('aviso').order('fecha', { ascending: false }).limit(15)),
      ]);
      return json({ movimientos, facturas, ajustes: perfil?.ajustes ?? ajustesBase, seguidos, avisos });
    }
    if (accion === 'manual') {
      const { local, categoria, compra, ahorro } = z
        .object({ local: nombre, categoria: nombre, compra: dinero, ahorro: dinero })
        .parse(b);
      if (ahorro <= 0 || ahorro > compra) return fail('Revisá los importes');
      return json(await read(table('movimiento').insert({ usuario, local, categoria, compra, ahorro })));
    }
    if (accion === 'ajustes')
      return json(await read(table('perfil').upsert({ usuario, ajustes: preferencias.parse(b) })));
    if (accion === 'push')
      return json(
        await read(
          table('perfil').upsert({
            usuario,
            token: z
              .string()
              .regex(/^(Expo|Exponent)PushToken\[[\w-]+\]$/)
              .nullable()
              .parse(b.token),
          }),
        ),
      );
    if (accion === 'seguir') {
      const comercio = id.parse(b.comercio);
      return json(
        await read(
          z.boolean().parse(b.seguir)
            ? table('seguir').upsert({ usuario, comercio })
            : table('seguir').delete().eq('usuario', usuario).eq('comercio', comercio),
        ),
      );
    }
    if (accion === 'denunciar')
      return json(
        await read(
          table('denuncia').insert({ usuario, promo: id.parse(b.promo), motivo: nombre.parse(b.motivo) }),
        ),
      );
    if (['sucursal', 'metricas', 'desactivar'].includes(accion)) {
      const seller = await getOwnSeller(locals.supabase, usuario);
      if (!seller) return fail('Necesitás un comercio', 403);
      const comercio = seller.id;
      if (accion === 'sucursal') {
        const data = z
          .object({
            ciudad: id,
            direccion: nombre,
            lat: z.number().min(-90).max(90),
            lon: z.number().min(-180).max(180),
          })
          .parse(b);
        return json(await read(table('sucursal').insert({ ...data, comercio })));
      }
      if (accion === 'desactivar')
        return json(
          await read(
            table('sucursal').update({ activa: false }).eq('id', id.parse(b.id)).eq('comercio', comercio),
          ),
        );
      const promos = await read(
        db.from('promo').select('id,nombre,aprobada,campania,estado').eq('id_comercio', comercio),
      );
      const ids = promos.map((p: any) => p.id);
      const [eventos, guardados, canjes] = await Promise.all([
        ids.length ? read(table('evento').select('promo,usuario,tipo,fecha').in('promo', ids)) : [],
        ids.length ? read(db.from('favorito').select('id_promo').in('id_promo', ids)) : [],
        read(
          table('movimiento')
            .select('id,promo,fecha,compra,ahorro,total,sucursal')
            .eq('comercio', comercio)
            .order('fecha', { ascending: false }),
        ),
      ]);
      const resumen = (ev: any[], g: any[], c: any[]) => ({
        Vistas: ev.filter((e) => e.tipo === 'vista').length,
        'Cuentas únicas': new Set(ev.map((e) => e.usuario).filter(Boolean)).size,
        Guardados: g.length,
        Rutas: ev.filter((e) => e.tipo === 'ruta').length,
        Compartidas: ev.filter((e) => e.tipo === 'compartir').length,
        Canjes: c.length,
        Compras: c.reduce((s, x) => s + x.compra, 0),
        Descuentos: c.reduce((s, x) => s + x.ahorro, 0),
      });
      return json({
        total: resumen(eventos, guardados, canjes),
        canjes,
        fechas: eventos.map((e: any) => diaAR(new Date(e.fecha))),
        promos: promos.map((p: any) => ({
          ...p,
          metricas: resumen(
            eventos.filter((e: any) => e.promo === p.id),
            guardados.filter((g: any) => g.id_promo === p.id),
            canjes.filter((c: any) => c.promo === p.id),
          ),
        })),
      });
    }
    return await gestionar(db, usuario, accion, b);
  } catch (e: any) {
    if (e instanceof z.ZodError || e instanceof SyntaxError) return fail('Revisá los campos enviados');
    return fail('No pudimos completar la operación', 500);
  }
};
export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) return fail('Ingresá a tu cuenta', 401);
  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return fail('Sin comercio', 403);
  return json(
    await read(
      getSupabaseServiceClient().from('ah_sucursal').select('*').eq('comercio', seller.id).eq('activa', true),
    ),
  );
};

async function gestionar(db: any, actor: string, accion: string, b: any) {
  const rol = (await read(db.from('ah_rol').select('rol').eq('usuario', actor).maybeSingle()))?.rol;
  if (!rol) return fail('Se requiere permiso de administración', 403);
  const full = rol === 'admin';
  const fuentes: Record<string, string> = {
    promo: 'id,nombre,id_comercio,estado,aprobada,campania,revision,bloqueada',
    comercio: 'id,nombre,ah_verificado(verificado)',
    ah_denuncia: '*',
    ah_sucursal: '*',
    ah_banco: '*',
    ...(full
      ? {
          usuario: 'id,nombre,apellido,tipo',
          ah_rol: '*',
          ah_audit: '*',
          ah_miembro: '*',
          ah_config: '*',
          ah_movimiento: 'id,comercio,fecha,compra,ahorro,total,promo',
          ah_factura: '*',
          plan_publicacion: 'id,duracion_dias,precio_por_dia,activo',
          adicional: 'id,nombre,precio_por_dia,activo',
          ciudad: 'id,nombre,id_provincia',
          provincia: 'id,nombre',
          ah_aviso: 'id,fecha,enviado',
        }
      : {}),
  };
  if (accion === 'gestion') {
    const tabla = z.string().parse(b.tabla);
    if (!Object.hasOwn(fuentes, tabla)) return fail('Sin acceso', 403);
    const desde = z
      .number()
      .int()
      .min(0)
      .parse(b.desde ?? 0);
    const key = ['ah_rol', 'ah_miembro'].includes(tabla) ? 'usuario' : 'id';
    const { data, count, error } = await db
      .from(tabla)
      .select(fuentes[tabla], { count: 'exact' })
      .order(key, { ascending: false })
      .range(desde, desde + 29);
    if (error) throw error;
    return json({ tablas: Object.keys(fuentes), data, count });
  }
  if (!full && !['aprobar', 'bloquear', 'resolver', 'verificar', 'revisar'].includes(accion))
    return fail('Solo administración', 403);
  const key = b.id ? id.parse(b.id) : null;
  const valor = () => z.boolean().parse(b.valor);
  const update = (t: string, v: any, k = 'id') =>
    db.from(t).update(v).eq(k, id.parse(key)).select(k).single();
  let q;
  switch (accion) {
    case 'aprobar': {
      const p = await read(db.from('promo').select('campania,revision').eq('id', id.parse(key)).single());
      if (!p.campania?.pro || validar(p.campania) || b.revision !== p.revision)
        return fail('Revisá la versión y las condiciones');
      q = db
        .from('promo')
        .update({ aprobada: valor() })
        .eq('id', key)
        .eq('revision', p.revision)
        .select('id')
        .single();
      break;
    }
    case 'bloquear':
      q = update('promo', { bloqueada: valor() });
      break;
    case 'resolver':
      q = update('ah_denuncia', { resuelta: true });
      break;
    case 'verificar':
      q = db.from('ah_verificado').upsert({ comercio: id.parse(key), verificado: valor() });
      break;
    case 'revisar':
      q = update('ah_banco', {
        estado: valor() ? 'vigente' : 'pendiente',
        revision: new Date().toISOString(),
      });
      break;
    case 'banco': {
      const datos = banco.parse(b.datos);
      if (datos.compatible && (!datos.promo || !datos.comercio))
        return fail('Indicá comercio y promoción confirmados');
      if (datos.promo)
        await read(
          db.from('promo').select('id').eq('id', datos.promo).eq('id_comercio', datos.comercio).single(),
        );
      if (datos.sucursal)
        await read(
          db
            .from('ah_sucursal')
            .select('id')
            .eq('id', datos.sucursal)
            .eq('comercio', datos.comercio)
            .single(),
        );
      q = key
        ? update('ah_banco', { datos, estado: 'pendiente', huella: null })
        : db.from('ah_banco').insert({ datos }).select('id').single();
      break;
    }
    case 'config': {
      const config = z
        .object({
          mensual: dinero.refine((v) => v > 0),
          precio_comercial: dinero.refine((v) => v > 0),
          dias_comerciales: z.number().int().min(1).max(366),
          beneficios: z.string().max(500),
          limite_inicial: z.number().int().positive(),
          limite_pro: z.number().int().positive(),
        })
        .parse(b);
      q = db.from('ah_config').update(config).eq('id', 1);
      break;
    }
    case 'tarifa':
      q = update(z.enum(['plan_publicacion', 'adicional']).parse(b.tabla), {
        precio_por_dia: dinero.parse(b.precio),
      });
      break;
    case 'suspender':
      q = update('ah_miembro', { suspendido: valor() }, 'usuario');
      break;
    case 'ciudad':
      q = db
        .from('ciudad')
        .insert({ nombre: nombre.parse(b.nombre), id_provincia: id.parse(b.provincia) })
        .select('id')
        .single();
      break;
    case 'moderador':
      q = valor()
        ? db.from('ah_rol').insert({ usuario: id.parse(key), rol: 'moderador' })
        : db.from('ah_rol').delete().eq('usuario', id.parse(key)).eq('rol', 'moderador');
      break;
    default:
      return fail('Acción desconocida', 404);
  }
  await read(
    db
      .from('ah_audit')
      .insert({
        actor,
        accion,
        objeto: JSON.stringify({
          id: key,
          valor: b.valor,
          tabla: b.tabla,
          precio: b.precio,
          mensual: b.mensual,
        }),
      }),
  );
  await read(q);
  if (accion === 'tarifa') clearPriceCatalogCache();
  return json({ ok: true });
}
