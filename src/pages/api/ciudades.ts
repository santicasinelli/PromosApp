import type { APIRoute } from 'astro';
import { publicCacheHeaders } from '../../lib/cache';

/**
 * Catálogo de ciudades para el autocomplete de registro de comercio
 * (`registrar_comercio` necesita un `id_ciudad` real de la tabla `ciudad`,
 * no un string libre). Usa el RPC `listar_ciudades`, que ya normaliza
 * acentos para el matching.
 */
export const GET: APIRoute = async ({ url, locals }) => {
  const q = url.searchParams.get('q')?.trim() || null;

  const { data, error } = await locals.supabase.rpc('listar_ciudades', {
    p_q: q,
    p_limite: 20,
  });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  return new Response(JSON.stringify(data ?? []), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...publicCacheHeaders(300, 3600) },
  });
};
