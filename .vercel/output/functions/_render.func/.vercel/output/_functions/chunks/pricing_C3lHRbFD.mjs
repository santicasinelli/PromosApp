const DURATION_LABELS = {
  "1d": "1 día (Relámpago)",
  "3d": "3 días (Fin de semana)",
  "7d": "7 días (Semanal)"
};
const DURATION_PRICE = {
  "1d": 990,
  "3d": 2228,
  "7d": 5198
};
const DURATION_DAYS = {
  "1d": 1,
  "3d": 3,
  "7d": 7
};
const UPSELL_DAILY_PRICE = 990;
const GOLD_DAILY_PRICE = 1485;
const PRO_PLAN_PRICE = 24900;
const PRO_MAX_ACTIVE_PROMOS = 10;
const MULTI_PROMO_DISCOUNT = 0.1;
function uniqueDates(blocks) {
  return [...new Set(blocks.flatMap((b) => b.dates))].sort();
}
function priceItem(item, isPro) {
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
    subtotal: base_price + upsell_price
  };
}
function priceCart(items, isPro) {
  const priced = items.map((i) => priceItem(i, isPro)).sort((a, b) => b.subtotal - a.subtotal);
  const subtotal = priced.reduce((acc, i) => acc + i.subtotal, 0);
  let discount = 0;
  if (priced.length > 1) {
    const discountable = priced.slice(1).reduce((acc, i) => acc + i.subtotal, 0);
    discount = Math.round(discountable * MULTI_PROMO_DISCOUNT);
  }
  return { items: priced, subtotal, discount, total: subtotal - discount };
}

export { DURATION_LABELS as D, GOLD_DAILY_PRICE as G, PRO_MAX_ACTIVE_PROMOS as P, UPSELL_DAILY_PRICE as U, PRO_PLAN_PRICE as a, DURATION_DAYS as b, DURATION_PRICE as c, priceCart as p };
