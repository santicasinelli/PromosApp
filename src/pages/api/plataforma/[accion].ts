import type { APIRoute } from 'astro';
import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { z } from 'zod';
import { getSupabaseServiceClient } from '../../../lib/supabaseServer';
import { getOwnSeller } from '../../../lib/sellerAuth';
import { preferencias, banco, dinero, diaAR, validar, ajustesBase } from '../../../lib/ahorro';
import { inicial, campania, calcular } from '../../../lib/ahorro';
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
    if (['pago', 'pro', 'contratar', 'cancelar'].includes(accion))
      return fail('Promos Pro está desactivada', 410);
    if (!import.meta.env.SUPABASE_SERVICE_ROLE_KEY) return fail('Servicio pendiente de configuración', 503);
    const db = getSupabaseServiceClient();
    const table = (name: string) => db.from('ah_' + name);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return fail('Se espera JSON');
    const raw = await request.text();
    if (raw.length > 64000) return fail('Solicitud demasiado grande');
    const b = JSON.parse(raw);
    const vigentes = async () =>
      (await read(table('banco').select('id,datos,revision').eq('estado', 'vigente'))).filter(
        (x: any) => x.datos.fin >= diaAR(),
      );
    if (accion === 'bancos') return json(await vigentes());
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
      const interesado =
        usuario &&
        (await read(
          table('evento')
            .select('id')
            .eq('promo', promo)
            .eq('usuario', usuario)
            .eq('tipo', 'interes')
            .maybeSingle(),
        ));
      return json({
        interesado: !!interesado,
        card,
        sucursales,
        medios: perfil?.ajustes.medios ?? [],
        seguido: !!seguido,
        bancos: bancos.map((x: any) => x.datos).filter((x: any) => x.promo === promo),
        verificado: !!verificado?.verificado,
      });
    }
    if (accion === 'evento') {
      const tipo = z.enum(['vista', 'ruta', 'compartir', 'interes']).parse(b.tipo);
      const promo = id.parse(b.promo);
      const card = await read(
        db.rpc('promosapp_card_base', { p_ciudad: null }).select('id').eq('id', promo).maybeSingle(),
      );
      if (!card) return fail('Publicación inactiva');
      if (tipo === 'interes' && !usuario) return fail('Ingresá para registrar tu interés', 401);
      const { error } = await table('evento').insert({ usuario, promo, tipo });
      if (error && !(tipo === 'interes' && error.code === '23505')) throw error;
      return json({ ok: true });
    }
    if (!usuario) return fail('Ingresá a tu cuenta', 401);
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
      const firma = (ahorro: number, tarifa: number) =>
        hash(
          JSON.stringify([
            'cotizacion',
            usuario,
            token,
            b.compra,
            b.unidades ?? 1,
            b.sucursal || null,
            ahorro,
            tarifa,
          ]),
        );
      if (accion === 'confirmar' && firma(b.ahorro, b.comision) !== b.cotizacion)
        return fail('Volvé a calcular el descuento', 409);
      const { data, error } =
        emitir && b.desde === 'descubrir'
          ? await db.rpc('ah_emitir_descubrir', {
              actor: usuario,
              oferta: id.parse(b.promo),
              secreto: hash(token),
              corto: hash(pin),
            })
          : await db.rpc('ah_canje', {
              actor: usuario,
              tarifa_esperada: accion === 'confirmar' ? dinero.parse(b.comision) : null,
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
      if (accion === 'cotizar') return json({ ...data, cotizacion: firma(data.ahorro, data.comision) });
      const origen = import.meta.env.PUBLIC_SITE_URL || new URL(request.url).origin;
      return json(emitir ? { ...data, token, pin, url: new URL('/caja#' + token, origen).href } : data);
    }
    if (['alta', 'baja', 'tarifa', 'liquidar'].includes(accion)) {
      const datos = ['alta', 'baja'].includes(accion)
        ? { usuario: id.parse(b.usuario) }
        : {
            monto: dinero.parse(b.monto),
            ...(accion === 'liquidar' ? { referencia: nombre.parse(b.referencia) } : {}),
          };
      const { error } = await db.rpc('ah_operar', {
        actor: usuario,
        tarea: accion,
        objeto: accion === 'tarifa' ? null : id.parse(b.id),
        datos,
      });
      if (error) return fail(error.code === 'P0001' ? error.message : 'Revisá la cuenta o la operación', 409);
      return json({ ok: true });
    }
    if (accion === 'finanzas') {
      const admin = z.boolean().parse(b.admin);
      if (
        admin &&
        !(await read(table('rol').select('rol').eq('usuario', usuario).eq('rol', 'admin').maybeSingle()))
      )
        return fail('Solo administración', 403);
      const seller = admin ? null : await getOwnSeller(locals.supabase, usuario);
      if (!admin && !seller) return fail('Sin permiso', 403);
      const scope = (q: any) => (seller ? q.eq('comercio', seller.id) : q);
      const desde = z
        .number()
        .int()
        .nonnegative()
        .parse(b.desde ?? 0);
      const saldos = await read(
        admin ? table('saldo_global').select('*') : scope(table('saldos').select('*')),
      );
      const config = await read(table('config').select('comision').single());
      let q = scope(
        table('comision').select(
          'id,comercio,monto,fecha,cobrada,referencia,canje:ah_movimiento(local,promo,total,sucursal)',
          { count: 'exact' },
        ),
      );
      q = b.cobradas ? q.not('cobrada', 'is', null) : q.is('cobrada', null);
      const { data, count, error } = await q.order('fecha', { ascending: false }).range(desde, desde + 19);
      if (error) throw error;
      const empleados = seller
        ? await read(
            table('empleado')
              .select('usuario,sucursal,local:ah_sucursal!inner(comercio,direccion,activa)')
              .eq('local.comercio', seller.id),
          )
        : [];
      return json({ saldos, config, data, count, empleados });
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
      const [metricas, canjes] = await Promise.all([
        read(db.rpc('ah_metricas', { tienda: comercio })),
        read(
          table('movimiento')
            .select('id,promo,fecha,compra,ahorro,total,sucursal')
            .eq('comercio', comercio)
            .order('fecha', { ascending: false })
            .limit(50),
        ),
      ]);
      return json({ ...metricas, canjes });
    }
    return await gestionar(db, usuario, accion, b);
  } catch (e: any) {
    if (e instanceof z.ZodError || e instanceof SyntaxError) return fail('Revisá los campos enviados');
    return fail('No pudimos completar la operación', 500);
  }
};
export const GET: APIRoute = async ({ locals, url, params }) => {
  if (!locals.user) return fail('Ingresá a tu cuenta', 401);
  const db = getSupabaseServiceClient();
  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (params.accion !== 'sucursales') return fail('Ruta desconocida', 404);
  const asignadas =
    !seller || url.searchParams.has('caja')
      ? await read(
          db
            .from('ah_empleado')
            .select('local:ah_sucursal!inner(id,direccion,activa)')
            .eq('usuario', locals.user.id)
            .eq('local.activa', true),
        )
      : [];
  const propias = seller
    ? await read(db.from('ah_sucursal').select('id,direccion').eq('comercio', seller.id).eq('activa', true))
    : [];
  if (!seller && !asignadas.length) return fail('Tu cuenta no tiene una caja autorizada', 403);
  const filas = [...propias, ...asignadas.map((x: any) => x.local)];
  return json(url.searchParams.has('caja') ? { filas, central: !!seller } : filas);
};

async function gestionar(db: any, actor: string, accion: string, b: any) {
  const rol = (await read(db.from('ah_rol').select('rol').eq('usuario', actor).maybeSingle()))?.rol;
  if (!rol) return fail('Se requiere permiso de administración', 403);
  const full = rol === 'admin';
  const fuentes: Record<string, string> = {
    promo: 'id,nombre,id_comercio,estado,aprobada,campania,revision,bloqueada',
    comercio: 'id,nombre,ficha_editorial,ah_verificado(verificado)',
    ah_denuncia: '*',
    ah_sucursal: '*',
    ah_banco: '*',
    ...(full
      ? {
          usuario: 'id,nombre,apellido,tipo',
          ah_rol: '*',
          ah_audit: '*',
          ah_reporte: '*',
          ah_movimiento: 'id,comercio,fecha,compra,ahorro,total,promo,operador,sucursal',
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
    const key = tabla === 'ah_rol' ? 'usuario' : tabla === 'ah_reporte' ? 'interesados' : 'id';
    const request = db
      .from(tabla)
      .select(fuentes[tabla], { count: 'exact' })
      .order(key, { ascending: false });
    if (tabla === 'ah_reporte') request.order('id');
    const { data, count, error } = await request.range(desde, desde + 29);
    if (error) throw error;
    return json({ full, tablas: Object.keys(fuentes), data, count });
  }
  if (!full && !['aprobar', 'bloquear', 'resolver', 'verificar', 'revisar'].includes(accion))
    return fail('Solo administración', 403);
  const key = b.id ? id.parse(b.id) : null;
  const valor = () => z.boolean().parse(b.valor);
  const update = (t: string, v: any, k = 'id') =>
    db.from(t).update(v).eq(k, id.parse(key)).select(k).single();
  let q;
  switch (accion) {
    case 'ficha': {
      if (key && b.verificada !== true) return fail('Verificá al titular');
      const datos = key
        ? { usuario: id.parse(b.usuario) }
        : z
            .object({
              nombre,
              calle: nombre,
              nro: nombre,
              lat: z.number().min(-90).max(90),
              lon: z.number().min(-180).max(180),
            })
            .parse(b);
      const { data, error } = await db.rpc('ah_ficha', { actor, tienda: key, datos });
      if (error) return fail(error.code === 'P0001' ? error.message : 'Revisá la ficha de Tandil', 409);
      return json({ id: data });
    }
    case 'catalogo': {
      const [comercios, categorias, sucursales] = await Promise.all([
        read(
          db
            .from('comercio')
            .select('id,nombre,direccion!inner(ciudad!inner(nombre))')
            .ilike('direccion.ciudad.nombre', 'Tandil')
            .eq('online', false)
            .order('nombre'),
        ),
        read(db.from('categoria').select('id,nombre').order('nombre')),
        read(db.from('ah_sucursal').select('id,comercio,direccion').eq('activa', true)),
      ]);
      return json({ comercios, categorias, sucursales });
    }
    case 'editorial': {
      const origen = b.origen ? id.parse(b.origen) : undefined;
      const tipo = origen
        ? 'cantidad'
        : z.enum(['porcentaje', 'pesos', 'cantidad']).parse(b.tipo ?? 'porcentaje');
      const imagen = b.imagen ? z.string().url().startsWith('https://').max(1200).parse(b.imagen) : null;
      const valor = tipo === 'cantidad' ? 0 : dinero.parse(b.valor);
      const antes = b.antes ? dinero.parse(Number(b.antes)) : 0;
      if (antes && !imagen) return fail('Para publicar un producto con precio, agregá también una foto.');
      const precio = calcular(
        antes,
        tipo === 'pesos' ? 'ahorro' : 'porcentaje',
        tipo === 'cantidad' ? 50 : valor,
      ).precio;
      if (antes && (precio < 0 || precio >= antes)) return fail('Revisá el precio habitual y el descuento.');
      const reglas = campania.parse({
        ...inicial,
        modo: antes ? 'producto' : 'general',
        productos: antes
          ? [{ nombre: b.nombre, foto: imagen, antes, precio, descripcion: b.condiciones, disponible: true }]
          : [],
        video: b.video || undefined,
        fuente: z.string().url().startsWith('https://').parse(b.fuente),
        condiciones: z.string().trim().min(1).max(1000).parse(b.condiciones),
        inicio: z.string().date().parse(b.inicio),
        fin: z.string().date().parse(b.fin),
        sucursales: b.sucursal ? [id.parse(b.sucursal)] : [],
        canjeable: !!origen,
        origen,
        tipo,
        valor,
      });
      if (validar(reglas) || (tipo !== 'cantidad' && !reglas.valor) || (origen && b.acuerdo !== true))
        return fail('Revisá el descuento y el acuerdo');
      const { error } = await db.rpc('ah_editorial', {
        actor,
        tienda: id.parse(b.comercio),
        categoria_id: id.parse(b.categoria),
        titulo: nombre.parse(b.nombre),
        etiqueta:
          tipo === 'cantidad' ? '2×1' : tipo === 'pesos' ? '$' + reglas.valor + ' OFF' : reglas.valor + '%',
        reglas,
        imagen,
      });
      return error
        ? fail(error.code === 'P0001' ? error.message : 'No se pudo publicar', 409)
        : json({ ok: true });
    }
    case 'aprobar': {
      const p = await read(db.from('promo').select('campania,revision').eq('id', id.parse(key)).single());
      if (!p.campania?.canjeable || validar(p.campania) || b.revision !== p.revision)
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
    db.from('ah_audit').insert({
      actor,
      accion,
      objeto: JSON.stringify({
        id: key,
        valor: b.valor,
        tabla: b.tabla,
        precio: b.precio,
        revision: b.revision,
      }),
    }),
  );
  await read(q);

  return json({ ok: true });
}
