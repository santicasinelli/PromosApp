export type Duration = '1d' | '3d' | '7d';

export const DURATIONS: Duration[] = ['1d', '3d', '7d'];

export const DURATION_LABELS: Record<Duration, string> = {
  '1d': '1 día (Relámpago)',
  '3d': '3 días (Fin de semana)',
  '7d': '7 días (Semanal)',
};

export const DURATION_DAYS: Record<Duration, number> = {
  '1d': 1,
  '3d': 3,
  '7d': 7,
};

/** `plan_publicacion.duracion_dias` -> clave de duración del checkout. */
export const DURATION_BY_DAYS: Record<number, Duration> = {
  1: '1d',
  3: '3d',
  7: '7d',
};

/**
 * Precios de publicación.
 *
 * `plan_publicacion` guarda `precio_por_dia`: el precio de UN día publicado con
 * ese plan. El total de un bloque es siempre `precio_por_dia * días`, por lo que
 * un plan de 3 días no vale 3 veces el de 1 día (los planes más largos son más
 * baratos por día). Los mismo para los adicionales de `adicional`, que también
 * son diarios.
 *
 * El catálogo real se lee de la base (ver `lib/priceCatalog.ts`); este valor es
 * solo el fallback que se usa si la base no tiene la fila.
 */
export interface PriceCatalog {
  plan_daily: Record<Duration, number>;
  destacar_daily: number;
  destacar_daily_pro?: number;
  instagram_daily: number;
  instagram_daily_pro?: number;
}

export const DEFAULT_CATALOG: PriceCatalog = {
  plan_daily: { '1d': 990, '3d': 830, '7d': 670 },
  destacar_daily: 4950,
  destacar_daily_pro: 990,
  instagram_daily: 4950,
  instagram_daily_pro: 990,
};

/** Precio total de un bloque de publicación = precio por día × días. */
export function planTotal(catalog: PriceCatalog, duration: Duration): number {
  return catalog.plan_daily[duration] * DURATION_DAYS[duration];
}

export const PRO_PLAN_PRICE = 24900;
export const PRO_PLAN_DAYS = 30;
export const PRO_MAX_ACTIVE_PROMOS = 10;

export const MULTI_PROMO_DISCOUNT = 0.1;

export interface DateBlock {
  duration: Duration;
  startDate: string;
  dates: string[];
}

export interface CartItemInput {
  promo_id: string;
  duration: Duration;
  blocks: DateBlock[];
  highlight_home: boolean;
  highlight_instagram: boolean;
  highlight_home_dates: string[];
  highlight_instagram_dates: string[];
}

/** Un bloque de fechas con su precio ya resuelto (días × precio por día). */
export interface PricedBlock {
  duration: Duration;
  fechas: string[];
  dias: number;
  precio_por_dia: number;
  subtotal: number;
}

export interface PricedItem extends CartItemInput {
  block_prices: PricedBlock[];
  base_price: number;
  upsell_price: number;
  home_cost: number;
  instagram_cost: number;
  total_days: number;
  subtotal: number;
  available_dates: string[];
}

function uniqueDates(blocks: DateBlock[]): string[] {
  return [...new Set(blocks.flatMap((b) => b.dates))].sort();
}

export function priceItem(item: CartItemInput, catalog: PriceCatalog, isPro: boolean): PricedItem {
  const allDates = uniqueDates(item.blocks);
  const total_days = allDates.length;

  const block_prices: PricedBlock[] = item.blocks.map((b) => {
    const fechas = [...b.dates].sort();
    const dias = fechas.length;
    const precio_por_dia = catalog.plan_daily[b.duration];
    return {
      duration: b.duration,
      fechas,
      dias,
      precio_por_dia,
      subtotal: isPro ? 0 : precio_por_dia * dias,
    };
  });

  const base_price = block_prices.reduce((acc, b) => acc + b.subtotal, 0);

  let home_cost = 0;
  let instagram_cost = 0;

  const homeDates = [...new Set((item.highlight_home_dates ?? []).filter((d) => allDates.includes(d)))].sort();
  const igDates = [...new Set((item.highlight_instagram_dates ?? []).filter((d) => allDates.includes(d)))].sort();

  const destacarDaily = isPro ? (catalog.destacar_daily_pro ?? catalog.destacar_daily) : catalog.destacar_daily;
  const instagramDaily = isPro ? (catalog.instagram_daily_pro ?? catalog.instagram_daily) : catalog.instagram_daily;

  if (item.highlight_home) home_cost = destacarDaily * homeDates.length;
  if (item.highlight_instagram) instagram_cost = instagramDaily * igDates.length;

  const upsell_price = home_cost + instagram_cost;

  return {
    ...item,
    highlight_home_dates: homeDates,
    highlight_instagram_dates: igDates,
    block_prices,
    base_price,
    upsell_price,
    home_cost,
    instagram_cost,
    total_days,
    subtotal: base_price + upsell_price,
    available_dates: allDates,
  } as PricedItem;
}

export interface CartPricing {
  items: PricedItem[];
  subtotal: number;
  discount: number;
  total: number;
}

export function priceCart(items: CartItemInput[], catalog: PriceCatalog, isPro: boolean): CartPricing {
  const priced = items.map((i) => priceItem(i, catalog, isPro)).sort((a, b) => b.subtotal - a.subtotal);
  const subtotal = priced.reduce((acc, i) => acc + i.subtotal, 0);

  let discount = 0;
  if (priced.length > 1) {
    const discountable = priced.slice(1).reduce((acc, i) => acc + i.subtotal, 0);
    discount = Math.round(discountable * MULTI_PROMO_DISCOUNT);
  }

  return { items: priced, subtotal, discount, total: subtotal - discount };
}