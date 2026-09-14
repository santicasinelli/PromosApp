/**
 * Lógica de precios de PromosApp (flujo 8 del brief).
 *
 * IMPORTANTE: estos valores SIEMPRE se recalculan en el servidor
 * (`src/pages/api/checkout/*`) a partir de lo que mandó el cliente
 * (duración + upsells elegidos), nunca confiando en un "total" que venga
 * del navegador. Así evitamos que alguien manipule el precio final.
 */

export type Duration = '1d' | '3d' | '7d';

export const DURATION_LABELS: Record<Duration, string> = {
  '1d': '1 día (Relámpago)',
  '3d': '3 días (Fin de semana)',
  '7d': '7 días (Semanal)',
};

// Precios de "Promos Sueltas", ya con el -25% aplicado en 3d/7d (según brief).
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

export const UPSELL_DAILY_PRICE = 990; // Destacar Inicio o Instagram, por separado
export const GOLD_DAILY_PRICE = 1485; // Promo GOLD = ambas combinadas

export const PRO_PLAN_PRICE = 24900;
export const PRO_PLAN_DAYS = 30;
export const PRO_MAX_ACTIVE_PROMOS = 10;

/**
 * Descuento por agregar más de una publicación al mismo carrito.
 * El brief pide "a más promos, se aplica descuento" pero no da el número
 * exacto — este 10% es un valor placeholder fácil de ajustar acá una vez
 * que el cliente confirme la regla real de negocio.
 */
export const MULTI_PROMO_DISCOUNT = 0.1;

export interface CartItemInput {
  promo_id: string;
  duration: Duration;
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
  subtotal: number; // base + upsell, SIN descuento por volumen todavía
}

/** Precio de un solo item, antes del descuento por volumen del carrito. */
export function priceItem(item: CartItemInput, isPro: boolean): PricedItem {
  const days = DURATION_DAYS[item.duration];
  const base_price = isPro ? 0 : DURATION_PRICE[item.duration];

  let gold_cost = 0;
  let home_cost = 0;
  let instagram_cost = 0;

  if (item.is_gold) {
    gold_cost = GOLD_DAILY_PRICE * days;
  } else {
    if (item.highlight_home) home_cost = UPSELL_DAILY_PRICE * days;
    if (item.highlight_instagram) instagram_cost = UPSELL_DAILY_PRICE * days;
  }

  const upsell_price = gold_cost + home_cost + instagram_cost;

  return {
    ...item,
    base_price,
    upsell_price,
    gold_cost,
    home_cost,
    instagram_cost,
    subtotal: base_price + upsell_price,
  };
}

export interface CartPricing {
  items: PricedItem[];
  subtotal: number;
  discount: number;
  total: number;
}

/**
 * Precio del carrito completo. El descuento por volumen se aplica sobre
 * todos los items salvo el más caro (que queda a precio de lista), y solo
 * cuando hay más de una publicación.
 */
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
