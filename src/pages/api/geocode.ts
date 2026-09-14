import type { APIRoute } from 'astro';
import { resolveCityFromCoords } from '../../lib/geocoding';
import { NO_CACHE_HEADERS } from '../../lib/cache';

export const GET: APIRoute = async ({ url }) => {
  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));

  if (Number.isNaN(lat) || Number.isNaN(lon)) {
    return new Response(JSON.stringify({ error: 'lat/lon inválidos' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
    });
  }

  const city = await resolveCityFromCoords(lat, lon);

  return new Response(JSON.stringify({ city }), {
    status: 200,
    // Resultado por-coordenada, no personal, pero corto: 1h alcanza y baja carga
    // sobre el proveedor de geocoding sin afectar el requisito de Supabase.
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, s-maxage=3600' },
  });
};
