import type { APIRoute } from 'astro';
import { NO_CACHE_HEADERS } from '../../lib/cache';
import { mapEmbeddedPromo, type EmbeddedPromoRow } from '../../lib/promos';
import { COMERCIO_DIRECCIONES_SELECT } from '../../lib/commerceAddresses';

const FAVORITE_FIELDS = `
  promo:promo (
    id, nombre, descripcion, precio, precio_anterior, exclusiva,
    dias_modo, dias_semana, dias_fechas,
    oferta_personalizada,
    oferta:oferta ( nombre ),
    comercio:comercio ( id, nombre, online, logo_path, direcciones:comercio_direccion ( ${COMERCIO_DIRECCIONES_SELECT} ) ),
    promo_imagen ( path, orden ),
    promo_publicacion ( destacar, publicar_instagram )
  )
`;

export const GET: APIRoute = async ({ locals }) => {
  const { user, supabase } = locals;

  if (!user) {
    return new Response(JSON.stringify({ authenticated: false, favorites: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
    });
  }

  const { data, error } = await supabase
    .from('favorito')
    .select(FAVORITE_FIELDS)
    .eq('id_usuario', user.id)
    .limit(12);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
    });
  }

  const favorites = (data ?? [])
    .map((f: any) => f.promo as EmbeddedPromoRow | null)
    .filter((p): p is EmbeddedPromoRow => !!p)
    .map((p) => mapEmbeddedPromo(p, supabase));

  return new Response(JSON.stringify({ authenticated: true, favorites }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
  });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const { user, supabase } = locals;
  if (!user) {
    return new Response(JSON.stringify({ error: 'No autenticado' }), { status: 401 });
  }
  const { promo_id, action } = await request.json();

  if (action === 'remove') {
    await supabase.from('favorito').delete().eq('id_usuario', user.id).eq('id_promo', promo_id);
  } else {
    await supabase.from('favorito').upsert(
      { id_usuario: user.id, id_promo: promo_id, created_at: new Date().toISOString() },
      { onConflict: 'id_usuario,id_promo' },
    );
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
  });
};
