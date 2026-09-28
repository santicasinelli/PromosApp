import type { APIRoute } from 'astro';
import { publicCacheHeaders } from '../../lib/cache';
import type { FilterData } from '../../lib/promos';

/**
 * Catálogo de filtros de la Home. Los chips de FilterBar.astro antes eran una
 * lista hardcodeada en el componente; ahora salen de la tabla `filtros`, que
 * es la misma fuente que usa `promo_filtro` para saber qué filtros tiene cada
 * promo. Así agregar un filtro es un INSERT, no un deploy.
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
