import type { PromoCardData } from './promos';
import { catalog, catalogType, catalogTypes, classifyProduct, normalize, tokens } from './productCatalog.ts';

export interface CatalogRow extends PromoCardData {
  id_categoria: string;
  categoria_slug?: string | null;
  subcategoria_slug?: string | null;
  created_at: string;
  vence: string | null;
  filtros: string[] | null;
  searchable: string;
  destacada: boolean;
}

const labels = new Map([...catalog, ...catalogTypes].map(t => [t.slug, tokens(t.name)]));
// Atajos de navegación frecuentes. Las palabras de un tipo compuesto no
// son intercambiables: "queso" no debe traer todos los lácteos.
const shortcuts = new Map<string, string[]>([
  ['hogar', ['hogar']], ['jardin', ['plantas']], ['planta', ['plantas']],
  ['belleza', ['belleza']], ['higiene', ['higiene', 'dental']],
  ['cabello', ['cabello']], ['piel', ['piel']], ['lacteo', ['lacteos']],
  ['limpieza', ['limpieza']], ['tecnologia', ['tecnologia']], ['deporte', ['deportes']],
  ['almacen', ['alimentos']], ['ropa', ['ropa']], ['calzado', ['calzado']],
  ['resto', ['comidas']], ['moda', ['moda']], ['perfumeria', ['perfumes']],
]);
const connectors = new Set(['de', 'del', 'el', 'la', 'los', 'las', 'y', 'e', 'para', 'en']);

export function indexProduct(row: CatalogRow, fallback: string) {
  const {
    id_categoria, categoria_slug, subcategoria_slug,
    created_at, filtros, searchable, destacada, ...card
  } = row;
  // La categoría/subcategoría guardada en la promo manda; el título solo se
  // usa como respaldo para filas viejas sin asignar.
  const stored = catalogType(categoria_slug, subcategoria_slug);
  const { group, item } = stored
    ? { group: stored.group.slug, item: stored.item.slug }
    : classifyProduct(card.title, fallback);
  const title = normalize(card.title).replace(/^prueba /, '').replace(/^.*?\b(?:off|\dx\d) en /, '');
  // Los textos importados incluyen precios y fechas que no identifican al producto.
  const detail = (card.description ?? '').split(/Precio promocional:|Vigencia:/i)[0];
  const primary = tokens(title);
  return {
    card, group, item, title, primary,
    words: [...primary, ...tokens(detail), ...tokens(card.seller.business_name)],
    created: Date.parse(created_at), end: card.vence ? Date.parse(card.vence) : Infinity,
    filters: filtros ?? [],
  };
}

export type Entry = ReturnType<typeof indexProduct>;

function sample(pool: Entry[], limit: number) {
  const size = Math.min(limit, pool.length);
  for (let i = 0; i < size; i++) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, size).map(e => e.card);
}

export function relatedPromos(entries: Entry[], id: string, now = Date.now()) {
  const current = entries.find(e => e.card.id === id);
  if (!current) return null;
  const seller = new Map<string, Entry>();
  const similar = new Map<string, Entry>();
  for (const e of entries) {
    if (e.card.id === id || e.end <= now) continue;
    if (e.card.seller.id === current.card.seller.id) seller.set(e.card.id, e);
    if (current.item && current.group === e.group && current.item === e.item) {
      similar.set(e.card.id, e);
    }
  }
  // Reservamos una alternativa del comercio si todas sus promos son del mismo tipo.
  const candidates = new Map(similar);
  if (seller.size && candidates.size > 1 && [...seller.keys()].every(key => candidates.has(key))) {
    const [reserved] = sample([...seller.values()], 1);
    candidates.delete(reserved.id);
  }
  const recommended = sample([...candidates.values()], 8);
  for (const card of recommended) {
    if (seller.size > 1) seller.delete(card.id);
  }
  return { moreFromSeller: sample([...seller.values()], 8), recommended };
}

interface Query {
  q: string;
  group: string | null;
  item: string | null;
  filters: string[];
  radius: number;
  shop: string | null;
  followers?: ReadonlyMap<string, number>;
  order: string | null;
  offset: number;
  limit: number;
}

function includes(words: string[], term: string) {
  return words.some(w => w === term || (term.length >= 4 && w.startsWith(term)));
}

export function validToday(e: Entry, now: number) {
  const valid = e.card.dias_validos;
  if (!valid) return true;
  const today = new Date(now - 3 * 3600_000); // Argentina, UTC-3
  return valid.modo === 'semana'
    ? valid.dias.includes(today.getUTCDay() || 7)
    : valid.fechas.includes(today.toISOString().slice(0, 10));
}

export function searchCatalog(entries: Entry[], query: Query, now = Date.now()) {
  const terms = tokens(query.q).filter(t => !connectors.has(t));
  function matchesFilter(e: Entry, filter: string) {
    if (filter === 'cercatuyo') {
      const distance = e.card.distance_m;
      return distance != null && distance <= Math.max(100, query.radius);
    }
    if (filter === 'hoy') return validToday(e, now);
    if (!e.filters.includes(filter)) return false;
    if (filter === 'nuevas') return e.created >= now - 7 * 86400_000;
    if (filter === 'vencepronto') return e.end <= now + 48 * 3600_000;
    return true;
  }

  const related = new Set<string>(terms.length === 1 ? shortcuts.get(terms[0]) : []);
  for (const [slug, name] of labels) {
    const parts = name.filter(t => !connectors.has(t));
    if (parts.length === terms.length && parts.every(t => terms.includes(t))) related.add(slug);
  }
  const counts: Record<string, number> = {};
  const shops = new Map<string, { id: string; name: string; count: number; logo: string | null }>();
  const matches: { entry: Entry; rank: number }[] = [];
  let groupTotal = 0;
  for (const e of entries) {
    if (e.end <= now) continue;
    if (query.group && e.group !== query.group) continue;
    if (!query.filters.every(f => matchesFilter(e, f))) continue;
    const categoryMatch = related.has(e.group) || (e.item && related.has(e.item));
    // Una búsqueda por rubro ignora coincidencias incidentales de marca,
    // como "La planta de café" cuando se busca "plantas".
    if (query.q && !categoryMatch) {
      if (related.size) continue;
      if (!terms.length || !terms.every(t => includes(e.words, t))) continue;
    }
    groupTotal++;
    if (e.item) counts[e.item] = (counts[e.item] ?? 0) + 1;
    if (query.item && e.item !== query.item) continue;
    const { id, business_name, logo_url } = e.card.seller;
    const shop = shops.get(id) ?? { id, name: business_name, count: 0, logo: logo_url ?? null };
    shop.count++;
    shops.set(id, shop);
    if (query.shop && query.shop !== id) continue;
    const rank = terms.reduce((sum, t) => sum + (e.primary[0] === t ? 5 : e.primary.includes(t) ? 3 : includes(e.primary, t) ? 2 : 0), 0);
    matches.push({ entry: e, rank });
  }

  matches.sort((a, b) => {
    const x = a.entry, y = b.entry;
    const price = (x.card.promo_price ?? Infinity) - (y.card.promo_price ?? Infinity);
    if (query.order === 'precio' && price) return price;
    if (query.order === 'recientes' && x.created !== y.created) return y.created - x.created;
    if (query.order === 'vencimiento' && x.end !== y.end) {
      return x.end === Infinity ? 1 : y.end === Infinity ? -1 : x.end - y.end;
    }
    if (query.order === 'cercanos') {
      const dx = x.card.distance_m ?? Infinity;
      const dy = y.card.distance_m ?? Infinity;
      if (dx !== dy) return dx === Infinity ? 1 : dy === Infinity ? -1 : dx - dy;
    }
    if (!terms.length && !query.group) {
      const featured = Number(y.card.is_gold) - Number(x.card.is_gold);
      if (featured) return featured;
      if (x.created !== y.created) return y.created - x.created;
    }
    return b.rank - a.rank || x.title.localeCompare(y.title, 'es') || price || x.card.id.localeCompare(y.card.id);
  });
  const followers = (id: string) => query.followers?.get(id) ?? 0;
  const popular = [...shops.values()].sort((a, b) =>
    followers(b.id) - followers(a.id) || b.count - a.count || a.name.localeCompare(b.name, 'es') || a.id.localeCompare(b.id));
  return {
    rows: matches.slice(query.offset, query.offset + query.limit).map(m => m.entry.card),
    total: matches.length, groupTotal, counts,
    shopCount: shops.size,
    shops: popular.slice(0, 10),
  };
}

export type CatalogResults = ReturnType<typeof searchCatalog>;
