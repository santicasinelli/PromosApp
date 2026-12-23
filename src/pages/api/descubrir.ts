import { inicial } from '../../lib/ahorro';
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getSupabaseServiceClient } from '../../lib/supabaseServer';
import { withSellerLogo } from '../../lib/promos';
import { dia, ordenar, type Publicacion } from '../../lib/descubrir';

const id = z.string().uuid();
const pedido = z.object({
  ciudad: z.string().trim().min(1).max(120),
  modo: z.enum(['vos', 'cerca', 'hoy']),
  coords: z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).nullish(),
  cursor: z.object({ k: z.number().int(), id }).nullish(),
  foco: id.nullish(),
  anterior: id.nullish(),
});
const senal = z.object({
  promo: id,
  tipo: z.enum(['vista', 'duracion', 'gusta', 'quitar', 'ruta', 'comercio', 'compartir']),
  visita: id.optional(),
  tiempo: z.number().int().min(0).max(300000).optional(),
});
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
export const POST: APIRoute = async ({ locals, request }) => {
  try {
    if (!request.headers.get('content-type')?.startsWith('application/json'))
      return json({ error: 'Se espera JSON' }, 415);
    const raw = await request.text();
    if (raw.length > 2048) return json({ error: 'Solicitud demasiado grande' }, 413);
    const body = JSON.parse(raw);
    const actor = locals.user?.id ?? null;
    const demo = import.meta.env.DEV && import.meta.env.PUBLIC_PROMOS_DEMO === '1';
    if (!demo && !import.meta.env.SUPABASE_SERVICE_ROLE_KEY)
      return json({ error: 'Descubrir requiere una conexión a la plataforma.' }, 503);
    const db = demo ? locals.supabase : getSupabaseServiceClient();
    if (body?.tipo) {
      const s = senal.parse(body);
      if (demo) return json({ ok: true });
      if (['gusta', 'quitar'].includes(s.tipo) && !actor)
        return json({ error: 'Ingresá para dar Me gusta' }, 401);
      if (['vista', 'duracion'].includes(s.tipo) && (!s.visita || s.tiempo == null))
        return json({ error: 'Falta duración' }, 400);
      const { data, error } = await db.rpc('ah_senal', {
        actor,
        oferta: s.promo,
        accion: s.tipo,
        clave: s.visita ?? null,
        tiempo: s.tiempo ?? null,
      });
      if (error) throw error;
      return data ? json({ ok: true }) : json({ error: 'La publicación ya no está activa' }, 404);
    }
    const { ciudad, modo, foco, cursor, coords, anterior } = pedido.parse(body);
    if (modo === 'cerca' && !coords)
      return json({ error: 'Activá tu ubicación para ver ofertas a cinco kilómetros.' }, 400);
    const focus = foco ?? null;
    const first = cursor ? null : focus;
    let items: Publicacion[], next;
    if (demo) {
      const { data, error } = await db.rpc('promosapp_card_base', { p_ciudad: ciudad });
      if (error) throw error;
      const all: Publicacion[] = data.filter((p: Publicacion) =>
        modo === 'hoy'
          ? p.vence && dia(Date.parse(p.vence) - 1) === dia(Date.now())
          : modo !== 'cerca' || (p.distance_m ?? Infinity) <= 5000,
      );
      for (const p of all) {
        p.sucursal = 'Centro · Tandil';
        p.filtros = ['enefectivo', 'contarjeta'];
        if (p.offer_label === '2x1') {
          p.verificado = true;
          p.seller.campania = {
            ...inicial,
            canjeable: true,
            tipo: 'cantidad',
            condiciones: 'Dos combos al precio de uno. Solo en el local de demostración.',
          };
        }
        if (p.title.includes('Studio'))
          p.seller.campania = {
            ...inicial,
            modo: 'varios',
            productos: [p, data[0]].map((x) => ({
              nombre: x.title,
              foto: x.image_url,
              precio: x.promo_price,
              antes: x.original_price,
              descripcion: x.description,
              disponible: true,
            })),
          };
      }
      if (modo === 'cerca') all.sort((a, b) => a.distance_m! - b.distance_m!);
      if (focus) all.sort((a, b) => Number(b.id === focus) - Number(a.id === focus));
      const start = cursor?.k || 0;
      items = all.slice(start, start + 4);
      next = all.length > start + 4 ? { k: start + 4, id: items[3].id } : null;
    } else {
      const { data, error } = await db.rpc('ah_descubrir', {
        actor,
        ciudad_elegida: ciudad,
        modo,
        latitud: coords ? +coords.lat.toFixed(3) : null,
        longitud: coords ? +coords.lon.toFixed(3) : null,
        foco: focus,
        despues: cursor ?? null,
        cantidad: 10,
      });
      if (error) throw error;
      items = data.items;
      next = data.cursor;
    }
    const ordered = ordenar(withSellerLogo(db, items), modo, first, anterior ?? undefined);
    return json({
      items: ordered.map(({ preferida, conocido, reciente, afinidad, ...p }) => p),
      cursor: next,
      ausente: !!first && !items.some((p) => p.id === first),
    });
  } catch (e) {
    return e instanceof z.ZodError || e instanceof SyntaxError
      ? json({ error: 'Revisá los datos enviados' }, 400)
      : json({ error: 'No pudimos cargar las promociones.' }, 503);
  }
};
