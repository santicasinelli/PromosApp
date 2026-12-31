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
    promo_publicacion ( destacar, publicar_instagram, estado, inicio, fin )
  )
`;

export const GET: APIRoute = async ({ locals, url }) => {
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

  let favorites = (data ?? [])
    .map((f: any) => f.promo as EmbeddedPromoRow | null)
    .filter((p): p is EmbeddedPromoRow => !!p)
    .map((p) => mapEmbeddedPromo(p, supabase));

  // Distancia desde la ubicación del usuario (si la compartió) a la dirección
  // más cercana de cada comercio, sin importar la ciudad de la promo.
  const lat = Number.parseFloat(url.searchParams.get('lat') ?? '');
  const lon = Number.parseFloat(url.searchParams.get('lon') ?? '');
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lon);

  if (hasCoords && favorites.length > 0) {
    const { data: distances } = await supabase.rpc('promosapp_distancias_promos', {
      p_ids: favorites.map((f) => f.id),
      p_lat: lat,
      p_lon: lon,
    });

    if (Array.isArray(distances)) {
      const byId = new Map<string, { distance_m: number; nearest_address: any }>(
        distances
          .filter((row: any) => typeof row?.distance_m === 'number')
          .map((row: any) => [
            row.id as string,
            { distance_m: row.distance_m as number, nearest_address: row.nearest_address ?? null },
          ]),
      );
      favorites = favorites.map((f) => {
        const d = byId.get(f.id);
        return d
          ? {
              ...f,
              distance_m: d.distance_m,
              seller: { ...f.seller, nearest_address: d.nearest_address },
            }
          : f;
      });
    }
  }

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
