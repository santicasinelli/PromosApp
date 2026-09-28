import type { PromoCardData } from '../lib/promos';

export default function PromoCardReact({ promo }: { promo: PromoCardData }) {
  const offerLabel = promo.offer_label?.trim();
  const sellerLogo = promo.seller.logo_url;

  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent('promosapp:open-promo', { detail: promo }))}
      className="promo-card group w-full overflow-hidden rounded-card border border-sand-300 bg-white text-left shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_28px_rgba(35,31,26,0.13)]"
    >
      {/* Image area 3:4 (vertical) */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-sand-200">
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

        {/* GOLD: con el logo de exclusiva se corre a la derecha para no
            quedar debajo. */}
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

      {/* Footer: logo + nombre a la izquierda, "Ver más" a la derecha. El
          resto de la promo se ve al abrirla. */}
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
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-600 text-white transition-colors group-hover:bg-red-700 sm:h-7 sm:w-7">
          <svg className="h-3.5 w-3.5 sm:h-4 sm:w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
      </div>
    </button>
  );
}