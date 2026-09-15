import type { APIRoute } from 'astro';
import { NO_CACHE_HEADERS } from '../../../../lib/cache';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
  });

const SELLER_PROMO_FIELDS = `
  id, nombre, descripcion, precio, estado, exclusiva, codigo,
  id_categoria, id_oferta, oferta_personalizada,
  promo_imagen ( path, orden )
`;

// Campos editables desde el creador de promo. `estado` se maneja aparte
// (pasar a 'ACTIVE' ocurre vía el flujo de checkout/pago, no desde acá).
const EDITABLE_FIELDS = [
  'nombre',
  'descripcion',
  'id_categoria',
  'precio',
  'id_oferta',
  'oferta_personalizada',
  'exclusiva',
  'codigo',
] as const;

function withImageUrl(row: any) {
  const images = [...(row.promo_imagen ?? [])].sort((a: any, b: any) => a.orden - b.orden);
  const { promo_imagen, ...rest } = row;
  return { ...rest, image_url: images[0]?.path ?? null };
}

export const GET: APIRoute = async ({ params, locals }) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);
  if (!params.id) return json({ error: 'Falta id' }, 400);

  const { data, error } = await locals.supabase
    .from('promo')
    .select(SELLER_PROMO_FIELDS)
    .eq('id', params.id)
    .maybeSingle();

  if (error) return json({ error: error.message }, 500);
  if (!data) return json({ error: 'No encontrada' }, 404);
  return json({ promo: withImageUrl(data) });
};

export const PATCH: APIRoute = async ({ params, request, locals }) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);
  if (!params.id) return json({ error: 'Falta id' }, 400);

  const body = await request.json();
  const updates: Record<string, unknown> = {};
  for (const field of EDITABLE_FIELDS) {
    if (field in body) updates[field] = body[field];
  }
  updates.updated_at = new Date().toISOString();

  // RLS (policy de "solo el dueño edita") ya garantiza que solo el vendedor
  // dueño del comercio puede tocar esta fila; no hace falta re-validar acá.
  const { data, error } = await locals.supabase
    .from('promo')
    .update(updates)
    .eq('id', params.id)
    .select(SELLER_PROMO_FIELDS)
    .maybeSingle();

  if (error) return json({ error: error.message }, 500);
  if (!data) return json({ error: 'No encontrada' }, 404);

  // La imagen vive en `promo_imagen`, no en una columna de `promo`. Se
  // maneja una sola imagen principal (orden = 0); ver índice único
  // `promo_imagen_id_promo_orden_key` creado en la migración de alineación.
  if ('image_url' in body) {
    if (body.image_url) {
      await locals.supabase
        .from('promo_imagen')
        .upsert(
          { id_promo: params.id, path: body.image_url, orden: 0 },
          { onConflict: 'id_promo,orden' },
        );
    } else {
      await locals.supabase.from('promo_imagen').delete().eq('id_promo', params.id).eq('orden', 0);
    }
  }

  const { data: refreshed } = await locals.supabase
    .from('promo')
    .select(SELLER_PROMO_FIELDS)
    .eq('id', params.id)
    .maybeSingle();

  return json({ promo: withImageUrl(refreshed ?? data) });
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);
  if (!params.id) return json({ error: 'Falta id' }, 400);

  const { error } = await locals.supabase.from('promo').delete().eq('id', params.id);
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true });
};
