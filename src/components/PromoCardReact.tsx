import type { PromoCardData } from '../lib/promos';

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

const formatDistance = (m: number) => {
  const rounded = Math.round(m);
  if (rounded < 1000) return `${rounded} m`;
  return `${(rounded / 1000).toFixed(1)} km`;
};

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
      className="promo-card group w-full overflow-hidden rounded-card border border-sand-300 bg-white text-left shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_28px_rgba(35,31,26,0.13)]"
    >
      {/* Image area */}
      <div className="relative h-24 w-full overflow-hidden bg-sand-200 sm:h-40">
        {promo.image_url ? (
          <img
            src={promo.image_url}
            alt={promo.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="grid h-full place-items-center text-ink-soft/50">Sin imagen</div>
        )}

        {/* Badges */}
        <div className="absolute left-2.5 top-2.5 flex items-start gap-2">
          {promo.is_gold && (
            <span className="rounded-md bg-brand px-2 py-0.5 text-[10px] font-bold italic text-white shadow-sm sm:px-2.5 sm:py-1 sm:text-[11px]">
              GOLD
            </span>
          )}
        </div>

        {discountPct && (
          <span className="absolute right-2 top-2 rounded-md bg-mustard px-2 py-0.5 text-xs font-extrabold italic text-ink shadow-sm sm:right-2.5 sm:top-2.5 sm:px-2.5 sm:py-1 sm:text-sm">
            -{discountPct}%
          </span>
        )}
      </div>

      {/* Body */}
      <div className="p-2.5 sm:p-3.5">
        <p className="mb-1 text-[9px] font-semibold uppercase tracking-wide text-ink-soft/60 sm:text-[11px]">
          {promo.seller.business_name}
        </p>
        <h3 className="line-clamp-2 font-display text-[13px] font-bold leading-snug text-ink sm:text-[15px]">
          {promo.title}
        </h3>

        <div className="mt-2.5 flex items-end justify-between">
          <div className="flex flex-col gap-1">
            {promo.promo_price != null && (
              <div className="flex items-baseline gap-1.5 sm:gap-2">
                <span className="font-display text-sm font-bold text-brand sm:text-lg">{fmt(promo.promo_price)}</span>
                {hasDiscount && (
                  <span className="text-xs text-ink-soft/60 line-through sm:text-sm">{fmt(promo.original_price!)}</span>
                )}
              </div>
            )}
            {promo.distance_m != null && (
              <span className="flex items-center gap-1 text-[11px] text-ink-soft/60 sm:text-xs">
                <svg className="h-2.5 w-2.5 sm:h-3 sm:w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                  <circle cx="12" cy="10" r="3"></circle>
                </svg>
                {formatDistance(promo.distance_m)}
              </span>
            )}
          </div>

          <span className="rounded-lg bg-brand px-2.5 py-1 text-[9px] font-bold italic text-white transition-colors group-hover:bg-brand-dark sm:px-3 sm:py-1.5 sm:text-[11px]">
            Ver más
          </span>
        </div>
      </div>
    </button>
  );
}
