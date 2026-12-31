import { createClient } from '@supabase/supabase-js';
import { getCategories, withSellerLogo } from './promos';
import { catalog, groupForName } from './productCatalog';
import { indexProduct, type CatalogRow } from './catalogSearch';
import { getSupabaseServiceClient } from './supabaseServer';

// Solo se consultan totales de comercios presentes en el catálogo público.
async function followerCounts(ids: string[]) {
  const counts = new Map<string, number>();
  if (!ids.length || !import.meta.env.SUPABASE_SERVICE_ROLE_KEY) return counts;
  const service = getSupabaseServiceClient();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await service.from('comercio')
      .select('id, comercio_seguidor(count)')
      .in('id', ids.slice(i, i + 100));
    if (error) return new Map<string, number>();
    for (const row of data) counts.set(row.id, row.comercio_seguidor[0]?.count ?? 0);
  }
  return counts;
}

// Índice público y efímero por ciudad. Nunca comparte sesión ni coordenadas.
export async function loadIndex(city: string, lat: number | null, lon: number | null) {
  const db = createClient(import.meta.env.PUBLIC_SUPABASE_URL, import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } });
  const categories = getCategories(db);
  const page = (from: number) => db.rpc('promosapp_card_base', {
    p_ciudad: city, p_lat: lat, p_lon: lon,
  }).order('id').range(from, from + 999);
  const [groups, first] = await Promise.all([categories, page(0)]);
  const legacy = new Map(groups.map(c => [c.id, groupForName(c.nombre)]));

  // Categoría y subcategoría elegidas por el vendedor (guardadas en promo).
  // PostgREST corta a 1000 filas por respuesta: se pagina con orden único.
  const assignments = new Map<string, { categoria_slug: string; subcategoria_slug: string }>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .rpc('promosapp_categorias_promos')
      .order('id')
      .range(from, from + 999);
    if (error) throw error;
    const rows = (data ?? []) as { id: string; categoria_slug: string; subcategoria_slug: string }[];
    for (const row of rows) {
      assignments.set(row.id, {
        categoria_slug: row.categoria_slug,
        subcategoria_slug: row.subcategoria_slug,
      });
    }
    if (rows.length < 1000) break;
  }

  const entries = [];
  // PostgREST limita cada respuesta a 1000. Orden único para no perder filas.
  for (let batch = first; ; batch = await page(entries.length)) {
    if (batch.error) throw batch.error;
    const rows = withSellerLogo(db, (batch.data ?? []) as CatalogRow[]);
    for (const row of rows) {
      const assigned = assignments.get(row.id);
      entries.push(indexProduct(
        assigned ? { ...row, ...assigned } : row,
        legacy.get(row.id_categoria) ?? 'otros',
      ));
    }
    if (rows.length < 1000) break;
  }
  const followers = await followerCounts([...new Set(entries.map(e => e.card.seller.id))]);
  return { legacy, entries, followers };
}

const indexes = new Map<string, { expires: number; data: ReturnType<typeof loadIndex> }>();
export function publicIndex(city: string) {
  const hit = indexes.get(city);
  if (hit && hit.expires > Date.now()) return hit.data;
  indexes.delete(city);
  if (indexes.size >= 4) indexes.delete(indexes.keys().next().value!);
  const data = loadIndex(city, null, null).catch(error => {
    if (indexes.get(city)?.data === data) indexes.delete(city);
    throw error;
  });
  indexes.set(city, { expires: Date.now() + 30000, data });
  return data;
}
