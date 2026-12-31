import type { APIRoute } from 'astro';
import { loadIndex, publicIndex } from '../../lib/catalogIndex.server';
import { NO_CACHE_HEADERS } from '../../lib/cache';
import { reelFeed } from '../../lib/reelFeed';

function ids(value: unknown, limit: number) {
  if (!Array.isArray(value)) return [];
  return value.slice(-limit).filter((id): id is string => typeof id === 'string' && id.length <= 64);
}

export const POST: APIRoute = async ({ request, locals }) => {
  const body = await request.json().catch(() => null);
  const city = typeof body?.city === 'string' ? body.city.trim() : '';
  if (!city || city.length > 120) return Response.json({}, { status: 400 });
  const { lat, lon } = body;
  const geo = Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180;
  const { user, supabase } = locals;
  try {
    // Las preferencias se leen bajo la sesión y RLS, fuera del índice compartido.
    const [index, favorites, follows] = await Promise.all([
      geo ? loadIndex(city, lat, lon) : publicIndex(city),
      user && supabase.from('favorito').select('id_promo').eq('id_usuario', user.id),
      user && supabase.from('comercio_seguidor').select('id_comercio').eq('id_usuario', user.id),
    ]);
    const feed = reelFeed(index.entries, {
      favorites: new Set(favorites?.data?.map(f => f.id_promo)),
      following: new Set(follows?.data?.map(f => f.id_comercio)),
      viewed: ids(body.viewed, 2000), keep: ids(body.keep, 32),
      interested: ids(body.interested, 32), skipped: ids(body.skipped, 32),
      shared: typeof body.shared === 'string' ? body.shared : undefined,
    });
    return Response.json(feed, { headers: NO_CACHE_HEADERS });
  } catch {
    return Response.json({ error: 'No se pudieron cargar los reels.' }, { status: 500, headers: NO_CACHE_HEADERS });
  }
};
