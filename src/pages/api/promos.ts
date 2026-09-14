import type { APIRoute } from 'astro';
import { getHomeSections } from '../../lib/promos';
import { publicCacheHeaders } from '../../lib/cache';

/**
 * Endpoint público de listados de promos. Deliberadamente separado del HTML
 * de la Home para que la caché de Vercel funcione bien: la clave de caché acá
 * es la URL completa (incluye ?ciudad=..., ?lat=..., ?lon=...), así una
 * ciudad nunca sirve el resultado cacheado de otra. Nunca devuelve nada
 * dependiente de sesión (eso vive en /api/favorites, sin caché).
 */
export const GET: APIRoute = async ({ url, locals }) => {
  const city = url.searchParams.get('ciudad');
  if (!city) {
    return new Response(JSON.stringify({ error: 'Falta el parámetro ciudad' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const lat = url.searchParams.get('lat');
  const lon = url.searchParams.get('lon');

  const sections = await getHomeSections(locals.supabase, {
    city,
    lat: lat ? Number(lat) : undefined,
    lon: lon ? Number(lon) : undefined,
  });

  return new Response(JSON.stringify(sections), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      ...publicCacheHeaders(), // s-maxage=60, stale-while-revalidate=300
    },
  });
};
