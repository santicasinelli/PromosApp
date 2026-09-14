/**
 * Estrategia de caché de PromosApp
 * ---------------------------------
 * Objetivo: la Home y los endpoints de listado de promos NO deben pegarle a
 * Supabase por cada visita. El primer request "hidrata" la caché de Vercel
 * (Edge/CDN) y todos los requests siguientes durante `S_MAXAGE` segundos se
 * sirven desde ahí, sin ejecutar el handler de nuevo.
 *
 * `stale-while-revalidate` además permite servir la versión vieja mientras se
 * revalida en background, así ningún usuario nota latencia de Supabase.
 *
 * IMPORTANTE: esto aplica a contenido público y no personalizado (listados de
 * promos por ciudad/categoría). Cualquier respuesta que dependa de la sesión
 * del usuario (favoritos, "soy vendedor") NO debe cachearse así — o hay que
 * separarla en su propio endpoint sin estos headers.
 */

export const S_MAXAGE = 60; // segundos que Vercel sirve la respuesta cacheada
export const SWR_WINDOW = 300; // margen adicional sirviendo "stale" mientras revalida

export function publicCacheHeaders(maxAge: number = S_MAXAGE, swr: number = SWR_WINDOW) {
  return {
    'Cache-Control': `public, s-maxage=${maxAge}, stale-while-revalidate=${swr}`,
  };
}

/** Para respuestas que NUNCA deben cachearse (dependen de sesión/usuario). */
export const NO_CACHE_HEADERS = {
  'Cache-Control': 'private, no-store',
};
