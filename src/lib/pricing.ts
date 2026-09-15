export type Duration = '1d' | '3d' | '7d';

export const DURATION_LABELS: Record<Duration, string> = {
  '1d': '1 día (Relámpago)',
  '3d': '3 días (Fin de semana)',
  '7d': '7 días (Semanal)',
};

export const DURATION_PRICE: Record<Duration, number> = {
  '1d': 990,
  '3d': 2228,
  '7d': 5198,
};

export const DURATION_DAYS: Record<Duration, number> = {
  '1d': 1,
  '3d': 3,
  '7d': 7,
};

export const UPSELL_DAILY_PRICE = 990;
export const GOLD_DAILY_PRICE = 1485;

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
  is_gold: boolean;
}

export interface PricedItem extends CartItemInput {
  base_price: number;
  upsell_price: number;
  gold_cost: number;
  home_cost: number;
  instagram_cost: number;
  total_days: number;
  subtotal: number;
}

function uniqueDates(blocks: DateBlock[]): string[] {
  return [...new Set(blocks.flatMap((b) => b.dates))].sort();
}

export function priceItem(item: CartItemInput, isPro: boolean): PricedItem {
  const allDates = uniqueDates(item.blocks);
  const total_days = allDates.length;

  const base_price = isPro ? 0 : item.blocks.reduce((acc, b) => acc + DURATION_PRICE[b.duration], 0);

  let gold_cost = 0;
  let home_cost = 0;
  let instagram_cost = 0;

  if (item.is_gold) {
    gold_cost = GOLD_DAILY_PRICE * total_days;
  } else {
    if (item.highlight_home) home_cost = UPSELL_DAILY_PRICE * total_days;
    if (item.highlight_instagram) instagram_cost = UPSELL_DAILY_PRICE * total_days;
  }

  const upsell_price = gold_cost + home_cost + instagram_cost;

  return {
    ...item,
    base_price,
    upsell_price,
    gold_cost,
    home_cost,
    instagram_cost,
    total_days,
    subtotal: base_price + upsell_price,
  };
}

export interface CartPricing {
  items: PricedItem[];
  subtotal: number;
  discount: number;
  total: number;
}

export function priceCart(items: CartItemInput[], isPro: boolean): CartPricing {
  const priced = items.map((i) => priceItem(i, isPro)).sort((a, b) => b.subtotal - a.subtotal);
  const subtotal = priced.reduce((acc, i) => acc + i.subtotal, 0);

  let discount = 0;
  if (priced.length > 1) {
    const discountable = priced.slice(1).reduce((acc, i) => acc + i.subtotal, 0);
    discount = Math.round(discountable * MULTI_PROMO_DISCOUNT);
  }

  return { items: priced, subtotal, discount, total: subtotal - discount };
}
