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
  const discountPct = hasDiscount
    ? Math.round(100 - (promo.promo_price! / promo.original_price!) * 100)
    : null;

  return (
    <div className="fixed inset-0 z-40 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={`Detalle de ${promo.title}`}>
      <div className="absolute inset-0 bg-ink/40" onClick={() => setPromo(null)} />
      <aside className="relative flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-card bg-white shadow-xl">
        {/* Hero image */}
        <div className="relative h-56 w-full shrink-0 bg-sand-200">
          {promo.image_url && (
            <img src={promo.image_url} alt={promo.title} className="h-full w-full object-cover" />
          )}

          {/* Badges overlay */}
          <div className="absolute left-3.5 top-3.5 flex items-start gap-2">
            {promo.is_gold && (
              <span className="rounded-md bg-brand px-2.5 py-1 text-xs font-bold italic text-white shadow-sm">
                GOLD
              </span>
            )}
          </div>

          {discountPct && (
            <span className="absolute bottom-3 left-3.5 rounded-md bg-mustard px-3 py-1.5 text-base font-extrabold italic text-ink shadow-sm">
              -{discountPct}%
            </span>
          )}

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
            <a
              href={`/comercio/${promo.seller.id}`}
              className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/60 hover:text-brand"
            >
              {promo.seller.business_name}
            </a>
            <h2 className="mt-1 font-display text-2xl font-bold leading-snug text-ink">{promo.title}</h2>
          </div>

          <div className="flex items-baseline gap-3">
            {promo.promo_price != null && (
              <span className="font-display text-3xl font-bold text-brand">{fmt(promo.promo_price)}</span>
            )}
            {hasDiscount && (
              <span className="text-lg text-ink-soft/60 line-through">{fmt(promo.original_price!)}</span>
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
