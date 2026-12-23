import type { APIRoute } from 'astro';
import { publicCacheHeaders, NO_CACHE_HEADERS } from '../../lib/cache';
import { RADIO_CERCA_TUYO_M, withSellerLogo, type PromoCardData } from '../../lib/promos';

// El id de categoría (y de cualquier otra cosa que sea uuid) tiene que tener
// forma de uuid: si no, Postgres responde "invalid input syntax for type
// uuid" y la API devuelve un 500 por un error del cliente.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  // Si la categoría no es un uuid, Postgres revienta la consulta y el error
  // llega como 500. Se corta acá con un 400 y un mensaje que se entienda.
  if (categoriaId && !UUID_RE.test(categoriaId)) {
    return new Response(JSON.stringify({ error: 'El parámetro categoria no es un id válido' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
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
    // 22P02 = invalid_text_representation: algún parámetro llegó a una
    // columna uuid con un valor que no lo es. Es un error del cliente, no
    // del servidor, así que se responde 400 y no 500.
    const entradaInvalida = (error as { code?: string }).code === '22P02';
    return new Response(
      JSON.stringify({ error: entradaInvalida ? 'Alguno de los parámetros no es válido' : error.message }),
      {
        status: entradaInvalida ? 400 : 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  // El RPC `buscar_promos` solo devuelve `seller.logo_path`; la URL pública la
  // resuelve el front con la key del proyecto (ver withSellerLogo). Sin esto la
  // card de búsqueda/categoría no puede mostrar el logo del comercio.
  const normalize=(s:string)=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
  const rows = withSellerLogo(locals.supabase, (data ?? []) as PromoCardData[]).map(card=>{
    const producto=q&&card.seller.campania?.productos.find(p=>p.disponible&&normalize(p.nombre).includes(normalize(q)))
    return producto?{...card,title:producto.nombre,image_url:producto.foto,original_price:producto.antes,promo_price:producto.precio,offer_label:Math.round(100*(producto.antes-producto.precio)/producto.antes)+'% OFF'}:card
  });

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
