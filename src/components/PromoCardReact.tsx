import PromoCountdown from './PromoCountdown';
import type { PromoCardData } from '../lib/promos';
import { promoOriginFromEl } from '../lib/promoTransition';

export default function PromoCardReact({
  promo,
  elevated = false,
}: {
  promo: PromoCardData;
  /** En la Home: sin borde y con más sombra para despegar la card del fondo. */
  elevated?: boolean;
}) {
  const offerLabel = promo.offer_label?.trim();
  const sellerLogo = promo.seller.logo_url;
  const cardClass = elevated
    ? 'promo-card group w-full overflow-hidden rounded-card bg-white text-left shadow-[0_6px_20px_-6px_rgba(35,31,26,0.24),0_1px_4px_rgba(35,31,26,0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_-8px_rgba(35,31,26,0.3)]'
    : 'promo-card group w-full overflow-hidden rounded-card border border-sand-300 bg-white text-left shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_28px_rgba(35,31,26,0.13)]';

  return (
    <div className="relative">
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
        className={cardClass}
      >
        {/* Image area 3:4 (vertical) */}
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-sand-200">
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

          {/* Logo de exclusiva: cuadro chico pegado a la esquina superior
              izquierda de la foto. Con `object-cover` en un cuadro cuadrado se
              recorta arriba y abajo, que es lo que se quiere. Sin fondo ni
              sombra detrás. */}
          {promo.exclusiva && (
            <span
              title="Promo exclusiva"
              className="pointer-events-none absolute left-1.5 top-1.5 z-10 block h-6 w-6 overflow-hidden sm:h-8 sm:w-8"
            >
              <img
                src="/logoapp.png"
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
                draggable={false}
              />
            </span>
          )}

          {/* Oferta, sobre la imagen y pegada al borde izquierdo */}
          {offerLabel && (
            <span className="absolute bottom-2.5 left-0 max-w-[calc(100%-0.625rem)] truncate rounded-r-md bg-brand px-2 py-0.5 text-[10px] font-extrabold uppercase italic leading-tight text-white shadow-sm sm:px-2.5 sm:text-[11px]">
              {offerLabel}
            </span>
          )}
        </div>

        {/* Footer: logo + nombre a la izquierda, "Ver más" a la derecha. El
            resto de la promo se ve al abrirla. */}
        <PromoCountdown end={promo.vence} />
        <div className="flex min-h-10 items-center gap-2 p-2 sm:min-h-11 sm:p-2.5">
          {sellerLogo && (
            <img
              src={sellerLogo}
              alt=""
              className="h-6 w-6 shrink-0 rounded-md object-cover ring-1 ring-sand-300 sm:h-7 sm:w-7"
              loading="lazy"
              draggable={false}
            />
          )}
          <p className="min-w-0 flex-1 truncate font-display text-[13px] font-normal leading-tight tracking-wide text-ink sm:text-[15px]">
            {promo.seller.business_name}
          </p>
        </div>
      </button>
    </div>
  );
}
