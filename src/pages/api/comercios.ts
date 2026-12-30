import type { APIRoute } from 'astro';
import { NO_CACHE_HEADERS, publicCacheHeaders } from '../../lib/cache';
import { bannerUrl, logoUrl } from '../../lib/promos';

/**
 * Comercios de la ciudad para el carrousel de la Home: banner, logo, nombre y
 * distancia al usuario. La distancia se calcula contra la dirección más
 * cercana del comercio (un comercio puede tener varias).
 */
export const GET: APIRoute = async ({ url, locals }) => {
  const city = url.searchParams.get('ciudad')?.trim();
  if (!city) {
    return new Response(JSON.stringify({ error: 'Falta el parámetro ciudad' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const lat = Number.parseFloat(url.searchParams.get('lat') ?? '');
  const lon = Number.parseFloat(url.searchParams.get('lon') ?? '');
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lon);

  const { data, error } = await locals.supabase.rpc('listar_comercios_home', {
    p_ciudad: city,
    p_lat: hasCoords ? lat : null,
    p_lon: hasCoords ? lon : null,
  });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const rows = (data ?? [])
    .map((row: any) => ({
      id: row.id as string,
      nombre: (row.nombre as string) || 'Comercio',
      logo_url: logoUrl(locals.supabase, row.logo_path),
      banner_url: bannerUrl(locals.supabase, row.banner_path),
      distance_m: row.distance_m as number | null,
    }))
    .filter((row) => row.logo_url && row.banner_url);

  return new Response(JSON.stringify(rows), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      ...(hasCoords ? NO_CACHE_HEADERS : publicCacheHeaders(60, 300)),
    },
  });
};
