import type { PromoCardData } from '../lib/promos';

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

export default function PromoCardReact({ promo }: { promo: PromoCardData }) {
  const hasDiscount =
    promo.original_price != null && promo.promo_price != null && promo.original_price > promo.promo_price;
  const discountPct = hasDiscount
    ? Math.round(100 - (promo.promo_price! / promo.original_price!) * 100)
    : null;

  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent('promosapp:open-promo', { detail: promo }))}
      className="w-full text-left rounded-card bg-white shadow-card transition-transform hover:-translate-y-0.5"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-card bg-sand-200">
        {promo.image_url ? (
          <img src={promo.image_url} alt={promo.title} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="grid h-full place-items-center text-ink-soft/50">Sin imagen</div>
        )}
        {promo.is_gold && (
          <span className="absolute left-2 top-2 rounded-full bg-mustard px-2 py-0.5 text-xs font-semibold text-ink">
            GOLD
          </span>
        )}
        {discountPct && (
          <span className="absolute right-2 top-2 rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-white">
            -{discountPct}%
          </span>
        )}
      </div>
      <div className="p-3">
        <p className="line-clamp-1 text-sm text-ink-soft">{promo.seller.business_name}</p>
        <h3 className="line-clamp-2 font-display text-base font-semibold leading-snug">{promo.title}</h3>
        <div className="mt-1.5 flex items-baseline gap-2">
          {promo.promo_price != null && (
            <span className="font-display text-lg font-bold text-brand">{fmt(promo.promo_price)}</span>
          )}
          {hasDiscount && (
            <span className="text-sm text-ink-soft/70 line-through">{fmt(promo.original_price!)}</span>
          )}
        </div>
      </div>
    </button>
  );
}
