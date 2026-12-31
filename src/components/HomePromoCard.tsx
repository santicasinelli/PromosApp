import PromoCountdown from './PromoCountdown';
import type { PromoCardData } from '../lib/promos';
import { promoOriginFromEl } from '../lib/promoTransition';
import { extraLocationsLabel, nearestSellerAddress, sellerLocationsCount } from '../lib/commerceAddresses';

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(n);

const formatDistance = (m: number) => {
  const rounded = Math.round(m);
  if (rounded < 1000) return `${rounded} m`;
  return `${(rounded / 1000).toFixed(rounded < 10000 ? 1 : 0).replace('.', ',')} km`;
};

/**
 * Card de promo para la Home: logo + comercio + distancia arriba, foto con
 * descuentos, y abajo título + precio.
 */
export default function HomePromoCard({ promo, showProduct = false }: { promo: PromoCardData; showProduct?: boolean }) {
  const sellerLogo = promo.seller.logo_url;
  const hasDiscount =
    promo.original_price != null &&
    promo.promo_price != null &&
    promo.original_price > promo.promo_price;

  const discountPct =
    hasDiscount && promo.original_price! > 0
      ? Math.round((1 - promo.promo_price! / promo.original_price!) * 100)
      : 0;
  const offerLabel =
    promo.offer_label?.trim() || (discountPct > 0 ? `${discountPct}% OFF` : null);

  // En resultados dejamos el descuento en la etiqueta y priorizamos nombre
  // y presentación para comparar el mismo producto en distintos comercios.
  const title = showProduct && offerLabel
    ? promo.title.replace(/^(?:\d+(?:da unidad al \d+)?% OFF|\dx\d) en /i, '')
    : promo.title;
  const size = showProduct && promo.description?.match(/·\s*(\d+(?:[.,]\d+)?\s*(?:kgs?|grs?|ml|lts?|cc|unidades?))\b/i)?.[1];

  const distanceLabel =
    promo.distance_m != null ? `A ${formatDistance(promo.distance_m)}` : null;
  const nearestAddress = nearestSellerAddress(promo.seller);
  const locationLabel = promo.seller.online
    ? 'Online'
    : distanceLabel || nearestAddress?.ciudad || promo.seller.city || promo.seller.addresses?.[0]?.ciudad || null;
  const extraLocations = promo.seller.online
    ? null
    : extraLocationsLabel(sellerLocationsCount(promo.seller));

  const cardClass =
    'promo-card group w-full overflow-hidden rounded-2xl bg-white text-left shadow-[0_6px_20px_-6px_rgba(35,31,26,0.24),0_1px_4px_rgba(35,31,26,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_-8px_rgba(35,31,26,0.3)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

  return (
    <button
      type="button"
      data-promo-id={promo.id}
      onClick={(e) =>
        window.dispatchEvent(
          new CustomEvent('promosapp:open-promo', {
            detail: { ...promo, origin: promoOriginFromEl(e.currentTarget) },
          }),
        )
      }
      className={showProduct ? cardClass + ' flex flex-col' : cardClass}
    >
      {/* Comercio + distancia */}
      <div className="flex w-full items-center gap-2.5 px-3 pb-2.5 pt-3 sm:gap-3 sm:px-3.5 sm:pb-3 sm:pt-3.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-sand-200 bg-white shadow-[0_1px_3px_rgba(35,31,26,0.08)] sm:h-11 sm:w-11 sm:rounded-xl">
          {sellerLogo ? (
            <img
              src={sellerLogo}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
              draggable={false}
            />
          ) : (
            <span className="font-display text-sm font-bold text-ink-soft sm:text-base">
              {(promo.seller.business_name || '?').trim().charAt(0).toUpperCase()}
            </span>
          )}
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-[13px] font-bold leading-tight text-ink sm:text-[15px]">
            {promo.seller.business_name}
          </span>
          {locationLabel && (
            <span className="mt-1 flex items-center gap-1 text-[11px] font-semibold leading-none text-ink sm:text-[12.5px]">
              {promo.seller.online ? (
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-ink-soft sm:h-4 sm:w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-ink-soft sm:h-4 sm:w-4" fill="currentColor" aria-hidden="true">
                  <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
                </svg>
              )}
              <span className="min-w-0 truncate">{locationLabel}</span>
              {extraLocations && (
                <span className="shrink-0 text-[10px] font-medium text-ink-soft sm:text-[11px]">
                  · {extraLocations}
                </span>
              )}
            </span>
          )}
        </span>
      </div>

      {/* Foto cuadrada con los badges arriba a la izquierda */}
      <div className="relative aspect-square w-full overflow-hidden bg-sand-200">
        {promo.image_url ? (
          <img
            src={promo.image_url}
            alt={promo.title}
            data-promo-img
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className="grid h-full place-items-center text-ink-soft/50">Sin imagen</div>
        )}

        {(promo.exclusiva || offerLabel) && (
          <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex max-w-[calc(100%-1.25rem)] flex-col items-start gap-1.5">
            {promo.exclusiva && (
              <img
                src="/exclusiva.webp"
                alt="Promo exclusiva"
                title="Promo exclusiva"
                loading="lazy"
                draggable={false}
                className="h-6 w-auto drop-shadow-sm sm:h-7"
              />
            )}
            {offerLabel && (
              <span className="max-w-full truncate rounded-full bg-[#FFD84D] px-2 py-1 text-[10px] font-extrabold leading-none text-[#231F1A] shadow-sm sm:px-2.5 sm:py-1.5 sm:text-[11px]">
                {offerLabel}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Título + precio */}
      <div className="px-3 pb-3 pt-2.5 sm:px-3.5 sm:pb-3.5 sm:pt-3">
        <p className="line-clamp-2 min-h-[2.4em] text-[13px] font-medium leading-[1.2] text-ink sm:text-[15px]">
          {title}
        </p>

        {size && !title.toLowerCase().includes(size.toLowerCase()) && (
          <p className="mt-1 text-xs text-ink-soft">{size}</p>
        )}
        {(promo.promo_price != null || hasDiscount) && (
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            {promo.promo_price != null && (
              <span className="text-[15px] font-extrabold leading-none text-ink sm:text-[17px]">
                {fmt(promo.promo_price)}
              </span>
            )}
            {hasDiscount && (
              <span className="text-[11px] font-medium leading-none text-ink-soft/70 line-through sm:text-xs">
                {fmt(promo.original_price!)}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="mt-auto w-full"><PromoCountdown end={promo.vence} /></div>
    </button>
  );
}
