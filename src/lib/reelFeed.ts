import { validToday, type Entry } from './catalogSearch.ts';
import type { PromoCardData } from './promos';

export type Reel = PromoCardData & { reason: string; expiresAt: number; saved: boolean };
interface Preferences {
  favorites: Set<string>;
  following: Set<string>;
  viewed: string[];
  interested: string[];
  skipped: string[];
  keep: string[];
  shared?: string;
}

const hour = 3600000;

export function reelFeed(entries: Entry[], prefs: Preferences, now = Date.now(), random = Math.random) {
  const byId = new Map(entries.map(e => [e.card.id, e]));
  const affinity = new Map<string, number>();
  function learn(id: string, weight: number) {
    const e = byId.get(id);
    if (!e) return;
    const add = (key: string, value: number) => affinity.set(key, (affinity.get(key) ?? 0) + value);
    add('group:' + e.group, weight * .45);
    if (e.item) add('item:' + e.item, weight);
    add('shop:' + e.card.seller.id, weight * .6);
  }
  prefs.favorites.forEach(id => learn(id, 2));
  prefs.interested.forEach(id => learn(id, 1.5));
  prefs.skipped.forEach(id => learn(id, -.5));
  const boost = (key: string) => 3 * Math.tanh((affinity.get(key) ?? 0) / 3);
  const viewed = new Set(prefs.viewed);
  const today = new Map([...byId].filter(([, e]) => e.end > now && validToday(e, now)));
  const midnight = (Math.floor((now - 3 * hour) / (24 * hour)) + 1) * 24 * hour + 3 * hour;
  const ranked = [...today.values()].map(entry => {
    const { card, group, item, created, end } = entry;
    const followed = prefs.following.has(card.seller.id);
    const saved = prefs.favorites.has(card.id);
    const interest = boost('group:' + group) + boost('item:' + item);
    const near = card.distance_m == null || card.seller.online ? 0 : 1 / (1 + card.distance_m / 1500);
    const discount = card.original_price && card.promo_price != null
      ? Math.max(0, Math.min(1, 1 - card.promo_price / card.original_price)) : 0;
    const fresh = Number.isFinite(created) ? Math.exp(-Math.max(0, now - created) / (72 * hour)) : 0;
    const ending = end - now < 24 * hour;
    const value = fresh * 2 + discount * 2 + near * 2 + Number(ending) + Number(!!card.exclusiva) + random();
    const score = value + interest + boost('shop:' + card.seller.id) + (followed ? 4 : 0) + (saved ? 1 : 0);
    const reason = followed ? 'Comercio que seguís' : interest > 1 ? 'Por tus intereses'
      : ending ? 'Vence pronto' : near >= .5 ? 'Cerca tuyo'
      : fresh > .71 ? 'Recién publicada' : 'Para vos';
    return { entry, score, value, reason, saved };
  });
  type Pick = typeof ranked[number];
  const lookup = new Map(ranked.map(p => [p.entry.card.id, p]));
  const keep = new Set(prefs.keep);
  if (prefs.shared) keep.add(prefs.shared);
  const selected: Pick[] = [];
  for (const id of keep) {
    const pick = lookup.get(id);
    if (pick) selected.push(pick);
  }
  const pool = ranked.filter(p => !keep.has(p.entry.card.id) && !viewed.has(p.entry.card.id));
  // En cada quinto lugar se exploran ofertas por valor y actualidad.
  // Penalizar repeticiones recientes permite variar incluso en catálogos desparejos.
  const count = Math.min(24, pool.length);
  for (let i = 0; i < count; i++) {
    const recent = selected.slice(-4).reverse();
    let best = 0;
    let highest = -Infinity;
    for (let j = 0; j < pool.length; j++) {
      const candidate = pool[j];
      const e = candidate.entry;
      let score = i % 5 === 4 ? candidate.value : candidate.score;
      recent.forEach(({ entry: previous }, offset) => {
        if (previous.card.seller.id === e.card.seller.id) score -= 6 / (offset + 1);
        if (previous.group === e.group) score -= 1.5 / (offset + 1);
        if (e.item && previous.item === e.item) score -= 3 / (offset + 1);
      });
      if (score > highest) {
        highest = score;
        best = j;
      }
    }
    selected.push(pool.splice(best, 1)[0]);
  }
  const rows: Reel[] = selected.map(({ entry, reason, saved }) => ({
    ...entry.card, reason, saved,
    expiresAt: Math.min(entry.end, entry.card.dias_validos ? midnight : Infinity, now + 24 * hour),
  }));
  return { rows, hasMore: pool.length > 0 };
}
