import type { APIRoute } from 'astro';
import { publicCacheHeaders } from '../../lib/cache';

/**
 * Catálogo de bancos y medios de pago (tabla `banco`), misma idea que
 * `/api/ciudades`: el RPC `listar_bancos` filtra por nombre normalizando
 * acentos y devuelve solo los activos.
 */
export const GET: APIRoute = async ({ url, locals }) => {
  const q = url.searchParams.get('q')?.trim() || null;

  const { data, error } = await locals.supabase.rpc('listar_bancos', {
    p_q: q,
    p_limite: 100,
  });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  return new Response(JSON.stringify(data ?? []), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...publicCacheHeaders(300, 3600) },
  });
};
