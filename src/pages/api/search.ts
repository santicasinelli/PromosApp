import type { APIRoute } from 'astro';
import { publicCacheHeaders, NO_CACHE_HEADERS } from '../../lib/cache';
import { RADIO_CERCA_TUYO_M, withSellerLogo } from '../../lib/promos';
import { catalog } from '../../lib/productCatalog';
import { relatedPromos, searchCatalog } from '../../lib/catalogSearch';
import { loadIndex, publicIndex } from '../../lib/catalogIndex.server';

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
