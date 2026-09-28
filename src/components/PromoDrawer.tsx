import { useEffect, useState } from 'react';
import type { PromoCardData } from '../lib/promos';

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

const formatDistance = (m: number) => {
  const rounded = Math.round(m);
  if (rounded < 1000) return `${rounded} m`;
  return `${(rounded / 1000).toFixed(1)} km`;
};

/**
 * Modal centrado que se abre al clickear una promo desde cualquier lado
 * (Home, secciones, buscador, etc.) sin navegar a otra página (flujo 4 del brief).
 */
export default function PromoDrawer() {
  const [promo, setPromo] = useState<PromoCardData | null>(null);
  const [fromMap, setFromMap] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<PromoCardData & { fromMap?: boolean }>).detail;
      setPromo(detail);
      setFromMap(Boolean(detail.fromMap));
    };
    window.addEventListener('promosapp:open-promo', handler);
    return () => window.removeEventListener('promosapp:open-promo', handler);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setPromo(null);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  if (!promo) return null;

  const hasDiscount =
    promo.original_price != null && promo.promo_price != null && promo.original_price > promo.promo_price;
  const offerLabel = promo.offer_label?.trim();
  const description = promo.description?.trim();

  return (
    <div className="fixed inset-0 z-40 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={`Detalle de ${promo.title}`}>
      <div className="absolute inset-0 bg-ink/40" onClick={() => setPromo(null)} />
      <aside className="relative flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-card bg-white shadow-xl">
        {/* Hero image */}
        <div className="relative h-56 w-full shrink-0 bg-sand-200">
          {promo.image_url && (
            <img src={promo.image_url} alt={promo.title} className="h-full w-full object-cover" />
          )}

          {/* Logo de exclusiva: cuadro chico pegado a la esquina superior
              izquierda, como en la card. */}
          {promo.exclusiva && (
            <span
              title="Promo exclusiva"
              className="pointer-events-none absolute left-2 top-2 z-10 block h-9 w-9 overflow-hidden"
            >
              <img
                src="/logoexclusiva.webp"
                alt=""
                className="h-full w-full object-cover"
                draggable={false}
              />
            </span>
          )}

          {/* Badges overlay. Con el logo de exclusiva, GOLD se corre a la
              derecha para no quedar debajo. */}
          <div
            className={`absolute top-2 flex items-start gap-2 ${
              promo.exclusiva ? 'right-2' : 'left-2'
            }`}
          >
            {promo.is_gold && (
              <span className="rounded-md bg-brand px-2.5 py-1 text-xs font-bold italic text-white shadow-sm">
                GOLD
              </span>
            )}
          </div>

          <button
            onClick={() => setPromo(null)}
            aria-label="Cerrar"
            className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-ink shadow-card backdrop-blur-sm transition-colors hover:bg-white"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          <div>
            {offerLabel && (
              <span className="mb-1.5 inline-block max-w-full truncate rounded-md bg-offer px-2 py-1 text-xs font-extrabold uppercase italic leading-tight text-ink shadow-sm">
                {offerLabel}
              </span>
            )}
            <a
              href={`/comercio/${promo.seller.id}`}
              className={`block text-[11px] font-semibold uppercase tracking-wide text-ink-soft/60 hover:text-brand ${offerLabel ? '' : 'mb-1'}`}
            >
              {promo.seller.business_name}
            </a>
            <h2 className="mt-1 font-display text-2xl font-bold leading-snug text-ink">{promo.title}</h2>
            {description && (
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{description}</p>
            )}
          </div>

          <div className="flex flex-col gap-0.5">
            {hasDiscount && (
              <span className="text-lg font-medium text-ink-soft/60 line-through">{fmt(promo.original_price!)}</span>
            )}
            {promo.promo_price != null && (
              <span className="font-display text-3xl font-bold leading-none text-brand">{fmt(promo.promo_price)}</span>
            )}
          </div>

          {promo.distance_m != null && (
            <div className="flex items-center gap-2 text-sm text-ink-soft">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                <circle cx="12" cy="10" r="3"></circle>
              </svg>
              {formatDistance(promo.distance_m)}
            </div>
          )}

          <div className="mt-auto flex flex-col gap-2 pt-4">
            {!fromMap && (
              <a href={`/mapa?seller=${promo.seller.id}`} className="btn-secondary w-full border-brand text-brand hover:bg-brand/5">
                Ver en mapa
              </a>
            )}
            <a href={`/comercio/${promo.seller.id}`} className="btn-primary w-full">
              Ver perfil del comercio
            </a>
          </div>
        </div>
      </aside>
    </div>
  );
}
