import type { APIRoute } from 'astro';
import { publicCacheHeaders } from '../../lib/cache';

/**
 * Búsqueda de promos (flujo 6). Delega todo el trabajo pesado (joins +
 * normalización de texto sin acentos) al RPC `buscar_promos`, que ya filtra
 * por ciudad, categoría (por id, tabla `categoria`) y texto libre.
 */
export const GET: APIRoute = async ({ url, locals }) => {
  const city = url.searchParams.get('ciudad');
  const q = url.searchParams.get('q')?.trim() || null;
  // El id de categoría (uuid de la tabla `categoria`), no un slug: ver CategoryPills.astro.
  const categoriaId = url.searchParams.get('categoria')?.trim() || null;

  if (!city) {
    return new Response(JSON.stringify({ error: 'Falta el parámetro ciudad' }), { status: 400 });
  }

  const { data, error } = await locals.supabase.rpc('buscar_promos', {
    p_ciudad: city,
    p_q: q,
    p_categoria_id: categoriaId,
    p_limite: 40,
  });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  return new Response(JSON.stringify(data ?? []), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...publicCacheHeaders(30, 120) },
  });
};
