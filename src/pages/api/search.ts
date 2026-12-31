import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { publicCacheHeaders, NO_CACHE_HEADERS } from '../../lib/cache';
import { getCategories, RADIO_CERCA_TUYO_M, withSellerLogo } from '../../lib/promos';
import { catalog, groupForName } from '../../lib/productCatalog';
import { indexProduct, relatedPromos, searchCatalog, type CatalogRow } from '../../lib/catalogSearch';
import { getSupabaseServiceClient } from '../../lib/supabaseServer';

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
async function loadIndex(city: string, lat: number | null, lon: number | null) {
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
function publicIndex(city: string) {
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

export const GET: APIRoute = async ({ url, locals }) => {
  const p = url.searchParams;
  const city = p.get('ciudad')?.trim();
  const q = p.get('q')?.trim() ?? '';
  const category = p.get('categoria')?.trim();
  const item = p.get('tipo');
  const filters = [...new Set(p.getAll('filtro').map(f => f.trim()).filter(Boolean))];
  const badRequest = (error: string) => Response.json({ error }, { status: 400 });
  if (!city || city.length > 120 || q.length > 150) return badRequest('Revisá la ciudad y la búsqueda.');
  const lat = parseFloat(p.get('lat') ?? '');
  const lon = parseFloat(p.get('lon') ?? '');
  const geo = Number.isFinite(lat) && Number.isFinite(lon);
  const radius = parseInt(p.get('radio') ?? '', 10) || RADIO_CERCA_TUYO_M;
  const limit = Math.min(100, Math.max(1, parseInt(p.get('limite') ?? '', 10) || 40));
  const offset = Math.max(0, parseInt(p.get('desde') ?? '', 10) || 0);
  const headers = geo ? NO_CACHE_HEADERS : publicCacheHeaders(30, 120);

  try {
    const promoId = p.get('relacionadas');
    if (promoId) {
      const { entries } = await publicIndex(city);
      const result = relatedPromos(entries, promoId);
      return Response.json(result, { headers: NO_CACHE_HEADERS, status: result ? 200 : 404 });
    }
    if (!p.has('catalogo') && !category && !item && !q && !offset && !filters.length && !p.has('comercio') && !p.has('orden')) {
      const { data, error } = await locals.supabase.rpc('buscar_promos', {
        p_ciudad: city, p_limite: limit, p_q: null, p_categoria_id: null, p_filtros: null,
        p_lat: geo ? lat : null, p_lon: geo ? lon : null, p_radius_m: radius,
      });
      if (error) throw error;
      return Response.json(withSellerLogo(locals.supabase, data ?? []), { headers });
    }

    const { entries, legacy, followers } = await (geo ? loadIndex(city, lat, lon) : publicIndex(city));
    const group = category ? legacy.get(category) ?? category : null;
    const selected = catalog.find(g => g.slug === group);
    if ((group && !selected) || (item && !selected?.types.some(t => t.slug === item))) {
      return badRequest('La categoría o el tipo de producto no existe.');
    }
    const result = searchCatalog(entries, {
      q, group, item, filters, radius, limit, offset, followers,
      shop: p.get('comercio'), order: p.get('orden'),
    });
    return Response.json(p.has('catalogo') ? result : result.rows, { headers });
  } catch {
    return Response.json({ error: 'No se pudieron cargar las promociones.' }, { status: 500 });
  }
};
