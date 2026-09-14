import type { APIRoute } from 'astro';
import { publicCacheHeaders } from '../../lib/cache';

export const GET: APIRoute = async ({ url, locals }) => {
  const city = url.searchParams.get('ciudad');
  if (!city) {
    return new Response(JSON.stringify({ error: 'Falta el parámetro ciudad' }), { status: 400 });
  }

  const { data, error } = await locals.supabase.rpc('map_promos', { target_city: city });
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  return new Response(JSON.stringify(data ?? []), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...publicCacheHeaders() },
  });
};
