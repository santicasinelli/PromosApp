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

/**
 * Máximo de promos **activas al mismo tiempo** por plan. Cuenta las filas de
 * `promo` en estado PUBLISHED/ACTIVE (no las fechas de cada publicación): es el
 * límite que se muestra en la página de planes y el que se valida antes de
 * publicar, para que el Plan Inicial no se acumulen más de 5.
 */
export const FREE_MAX_ACTIVE_PROMOS = 5;
export const PRO_MAX_ACTIVE_PROMOS = 10;

export function maxActivePromos(isPro: boolean): number {
  return isPro ? PRO_MAX_ACTIVE_PROMOS : FREE_MAX_ACTIVE_PROMOS;
}

/**
 * Aviso de límite, en un solo lugar para que el backend y la UI digan
 * exactamente lo mismo.
 */
export function activePromosLimitMessage(limit: number, isPro: boolean): string {
  return isPro
    ? `Con Plan Pro podés tener hasta ${limit} promos activas al mismo tiempo.`
    : `El Plan Inicial permite hasta ${limit} promos activas al mismo tiempo. Actualizá a Plan Pro para publicar más.`;
}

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

/**
 * Un bloque de fechas con su precio ya resuelto.
 *
 * `precio_por_dia` es el valor del catálogo (`plan_publicacion.precio_por_dia`)
 * y `precio_unitario` lo que realmente se cobra por día: con Plan Pro la
 * publicación es gratis, así que vale 0. El checkout escribe una fila de
 * `orden_item` por bloque y la base exige `subtotal = cantidad × precio_unitario`,
 * por lo que el 0 de Pro tiene que ir en `precio_unitario`.
 */
export interface PricedBlock {
  duration: Duration;
  fechas: string[];
  dias: number;
  precio_por_dia: number;
  precio_unitario: number;
  subtotal: number;
}

export interface PricedItem extends CartItemInput {
  block_prices: PricedBlock[];
  base_price: number;
  upsell_price: number;
  home_cost: number;
  instagram_cost: number;
  home_unit_price: number;
  instagram_unit_price: number;
  total_days: number;
  subtotal: number;
  available_dates: string[];
}

function uniqueDates(blocks: DateBlock[]): string[] {
  return [...new Set(blocks.flatMap((b) => b.dates))].sort();
}

/**
 * Días que se cobran por un adicional.
 *
 * `selected` son los días que eligió el vendedor (nunca pueden estar fuera de
 * `available`). Si el adicional está activo pero no se eligió ningún día —por
 * ejemplo porque se ticked antes de elegir fechas— se cobran todos los días
 * disponibles: cobrar de menos dejaría el adicional gratis sin querer.
 */
export function resolveUpsellDates(
  enabled: boolean,
  selected: string[] | undefined,
  available: string[],
): string[] {
  const valid = (selected ?? []).filter((d) => available.includes(d));
  const unique = [...new Set(valid)].sort();
  return enabled ? (unique.length > 0 ? unique : [...available]) : [];
}

/** Precio diario de un adicional, con el descuento de Plan Pro si corresponde. */
export function upsellDaily(catalog: PriceCatalog, key: 'destacar' | 'instagram', isPro: boolean): number {
  const full = key === 'destacar' ? catalog.destacar_daily : catalog.instagram_daily;
  const pro = key === 'destacar' ? catalog.destacar_daily_pro : catalog.instagram_daily_pro;
  return isPro ? (pro ?? full) : full;
}

export function priceItem(item: CartItemInput, catalog: PriceCatalog, isPro: boolean): PricedItem {
  const allDates = uniqueDates(item.blocks);
  const total_days = allDates.length;

  const block_prices: PricedBlock[] = item.blocks.map((b) => {
    const fechas = [...new Set(b.dates)].sort();
    const dias = fechas.length;
    const precio_por_dia = catalog.plan_daily[b.duration];
    const precio_unitario = isPro ? 0 : precio_por_dia;
    return {
      duration: b.duration,
      fechas,
      dias,
      precio_por_dia,
      precio_unitario,
      subtotal: precio_unitario * dias,
    };
  });

  const base_price = block_prices.reduce((acc, b) => acc + b.subtotal, 0);

  const homeDates = resolveUpsellDates(item.highlight_home, item.highlight_home_dates, allDates);
  const igDates = resolveUpsellDates(item.highlight_instagram, item.highlight_instagram_dates, allDates);

  const home_unit_price = upsellDaily(catalog, 'destacar', isPro);
  const instagram_unit_price = upsellDaily(catalog, 'instagram', isPro);

  const home_cost = item.highlight_home ? home_unit_price * homeDates.length : 0;
  const instagram_cost = item.highlight_instagram ? instagram_unit_price * igDates.length : 0;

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
    home_unit_price,
    instagram_unit_price,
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