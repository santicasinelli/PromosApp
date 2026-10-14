import type { APIRoute } from 'astro';
import { publicCacheHeaders, NO_CACHE_HEADERS } from '../../lib/cache';
import { RADIO_CERCA_TUYO_M, withSellerLogo, type PromoCardData } from '../../lib/promos';

/**
 * Búsqueda de promos (flujo 6). Delega todo el trabajo pesado (joins +
 * normalización de texto sin acentos) al RPC `buscar_promos`, que ya filtra
 * por ciudad, categoría (por id, tabla `categoria`), texto libre y filtros
 * (slugs de la tabla `filtros`, combinables: todos deben cumplirse).
 *
 * "Cerca tuyo" es el único filtro que necesita coordenadas: no se materializa
 * en `promo_filtro` porque depende de dónde esté el usuario, no de la promo.
 * Por eso lat/lon/radio viajan siempre y el RPC decide.
 */
export const GET: APIRoute = async ({ url, locals }) => {
  const city = url.searchParams.get('ciudad');
  const q = url.searchParams.get('q')?.trim() || null;
  // El id de categoría (uuid de la tabla `categoria`), no un slug: ver CategoryPills.astro.
  const categoriaId = url.searchParams.get('categoria')?.trim() || null;
  // Slugs de la tabla `filtros`, repetibles: `?filtro=nuevas&filtro=online`.
  // Una promo tiene que cumplir TODOS los seleccionados.
  const filtros = [...new Set((url.searchParams.getAll('filtro') as string[]).map((s) => s.trim()).filter(Boolean))];

  if (!city) {
    return new Response(JSON.stringify({ error: 'Falta el parámetro ciudad' }), { status: 400 });
  }

  const lat = Number.parseFloat(url.searchParams.get('lat') ?? '');
  const lon = Number.parseFloat(url.searchParams.get('lon') ?? '');
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lon);
  const radiusM = Number.parseInt(url.searchParams.get('radio') ?? '', 10);

  const { data, error } = await locals.supabase.rpc('buscar_promos', {
    p_ciudad: city,
    p_q: q,
    p_categoria_id: categoriaId,
    p_limite: 40,
    p_filtros: filtros.length > 0 ? filtros : null,
    p_lat: hasCoords ? lat : null,
    p_lon: hasCoords ? lon : null,
    p_radius_m: Number.isFinite(radiusM) ? radiusM : RADIO_CERCA_TUYO_M,
  });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  // El RPC `buscar_promos` solo devuelve `seller.logo_path`; la URL pública la
  // resuelve el front con la key del proyecto (ver withSellerLogo). Sin esto la
  // card de búsqueda/categoría no puede mostrar el logo del comercio.
  const rows = withSellerLogo(locals.supabase, (data ?? []) as PromoCardData[]);

  // Con coordenadas la respuesta deja de ser contenido público: depende de
  // dónde está el usuario. Cachearla en el CDN compartido dejaría la lat/lon
  // precisa en la clave y serviría un resultado por ubicación desde un cache
  // que todos leen (ver la nota de src/lib/cache.ts). Sin geo es la búsqueda
  // por texto normal y sí se cachea.
  const headers = hasCoords ? NO_CACHE_HEADERS : publicCacheHeaders(30, 120);

  return new Response(JSON.stringify(rows), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
};
