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
  const offerLabel = promo.offer_label?.trim();
  const sellerLogo = promo.seller.logo_url;

  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent('promosapp:open-promo', { detail: promo }))}
      className="promo-card group w-full overflow-hidden rounded-card border border-sand-300 bg-white text-left shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_28px_rgba(35,31,26,0.13)]"
    >
      {/* Image area */}
      <div className="relative h-20 w-full overflow-hidden bg-sand-200 sm:h-24">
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
              src="/logoexclusiva.webp"
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
              draggable={false}
            />
          </span>
        )}

        {/* Badges. Con el logo de exclusiva, GOLD se corre a la derecha para
            no quedar debajo. */}
        <div
          className={`absolute top-1.5 flex items-start gap-2 sm:top-2.5 ${promo.exclusiva ? 'right-1.5 sm:right-2.5' : 'left-1.5 sm:left-2.5'}`}
        >
          {promo.is_gold && (
            <span className="rounded-md bg-brand px-2 py-0.5 text-[10px] font-bold italic text-white shadow-sm sm:px-2.5 sm:py-1 sm:text-[11px]">
              GOLD
            </span>
          )}
        </div>

        {/* Oferta, sobre la imagen y pegada al borde izquierdo */}
        {offerLabel && (
          <span className="absolute bottom-2.5 left-0 max-w-[calc(100%-0.625rem)] truncate rounded-r-md bg-offer px-1.5 py-0.5 text-[9px] font-extrabold uppercase italic leading-tight text-ink shadow-sm sm:px-2 sm:text-[10px]">
            {offerLabel}
          </span>
        )}
      </div>

      {/* Body */}
      <div className="p-2 sm:p-2.5">
        {/* Comercio: logo chiquito a la izquierda + nombre, y la distancia (o
            ciudad) a la derecha en azul. Altura fija para que las cards sin
            logo midan igual que las que tienen. */}
        <div className="mb-1 flex h-6 items-center gap-2 sm:h-7">
          {sellerLogo && (
            <img
              src={sellerLogo}
              alt=""
              className="h-6 w-6 shrink-0 rounded-md object-cover ring-1 ring-sand-300 sm:h-7 sm:w-7"
              loading="lazy"
              draggable={false}
            />
          )}
          <p className="min-w-0 flex-1 truncate font-display text-[11px] font-normal leading-tight tracking-wide text-ink sm:text-[13px]">
            {promo.seller.business_name}
          </p>
          {promo.distance_m != null ? (
            <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-blue-600 sm:text-xs">
              <svg className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                <circle cx="12" cy="10" r="3"></circle>
              </svg>
              {formatDistance(promo.distance_m)}
            </span>
          ) : promo.seller.city ? (
            <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-blue-600 sm:text-xs">
              <svg className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                <circle cx="12" cy="10" r="3"></circle>
              </svg>
              {promo.seller.city}
            </span>
          ) : null}
        </div>
        <h3 className="line-clamp-1 font-display text-[13px] font-bold leading-snug text-ink sm:text-[15px]">
          {promo.title}
        </h3>

        {/* Precios: el final va a la derecha del anterior, y "Ver más" a la
            derecha de ambos. `min-h` reserva la altura aunque la promo no tenga
            precios, para que todas las cards midan lo mismo. */}
        <div className="mt-1 flex min-h-6 items-center gap-2 sm:min-h-7">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            {hasDiscount && (
              <span className="text-[11px] font-medium text-ink-soft/60 line-through sm:text-sm">
                {fmt(promo.original_price!)}
              </span>
            )}
            {promo.promo_price != null && (
              <span className="font-display text-base font-bold leading-none text-brand sm:text-xl">
                {fmt(promo.promo_price)}
              </span>
            )}
          </div>

          <span className="ml-auto shrink-0 rounded-lg bg-brand px-2.5 py-1 text-[9px] font-bold italic text-white transition-colors group-hover:bg-brand-dark sm:px-3 sm:py-1.5 sm:text-[11px]">
            Ver más
          </span>
        </div>
      </div>
    </button>
  );
}
