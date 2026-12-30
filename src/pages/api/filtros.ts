import type { APIRoute } from 'astro';
import { publicCacheHeaders } from '../../lib/cache';
import type { FilterData } from '../../lib/promos';

/**
 * Catálogo de filtros activos de la tabla `filtros`, también usada por
 * `promo_filtro` para identificar los filtros de cada promoción.
 */
export const GET: APIRoute = async ({ locals }) => {
  const { data, error } = await locals.supabase
    .from('filtros')
    .select('id, nombre, slug, icono, orden')
    .eq('activo', true)
    .order('orden');

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  const filtros = (data ?? []) as FilterData[];

  // El bucket es público, pero armar la URL acá evita que el cliente tenga que
  // conocer el nombre del bucket.
  const iconos: Record<string, string> = {};
  for (const f of filtros) {
    if (f.icono) {
      iconos[f.slug] = locals.supabase.storage.from('filtros').getPublicUrl(f.icono).data.publicUrl;
    }
  }

  return new Response(JSON.stringify({ filtros, iconos }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...publicCacheHeaders(300, 3600) },
  });
};
