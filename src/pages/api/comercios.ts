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

  const baseRows = (data ?? [])
    .map((row: any) => ({
      id: row.id as string,
      nombre: (row.nombre as string) || 'Comercio',
      logo_url: logoUrl(locals.supabase, row.logo_path),
      banner_url: bannerUrl(locals.supabase, row.banner_path),
      distance_m: row.distance_m as number | null,
      ubicaciones: 1,
    }))
    .filter((row: { logo_url: string | null; banner_url: string | null }) => row.logo_url && row.banner_url);

  // Cantidad de direcciones de cada comercio para mostrar "+N ubicación/es".
  if (baseRows.length > 0) {
    const { data: direcciones } = await locals.supabase
      .from('comercio_direccion')
      .select('id_comercio')
      .in('id_comercio', baseRows.map((r: { id: string }) => r.id));
    const counts = new Map<string, number>();
    for (const d of (direcciones ?? []) as { id_comercio: string }[]) {
      counts.set(d.id_comercio, (counts.get(d.id_comercio) ?? 0) + 1);
    }
    for (const row of baseRows) row.ubicaciones = counts.get(row.id) ?? 1;
  }
  const rows = baseRows;

  return new Response(JSON.stringify(rows), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      ...(hasCoords ? NO_CACHE_HEADERS : publicCacheHeaders(60, 300)),
    },
  });
};
