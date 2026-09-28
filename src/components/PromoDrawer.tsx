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
 * El fondo es la imagen de la promo difuminada, con los datos encima.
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
      <aside className="relative flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-card bg-ink shadow-xl">
        {/* Fondo: la imagen de la promo difuminada */}
        <div className="absolute inset-0 overflow-hidden">
          {promo.image_url && (
            <img src={promo.image_url} alt="" className="h-full w-full scale-110 object-cover blur-lg" />
          )}
        </div>
        {/* Oscurecimiento parejo (sin degradado) para que el contenido se lea */}
        <div className="absolute inset-0 bg-ink/50" />

        {/* Logo de exclusiva: cuadro pegado a la esquina superior izquierda. */}
        {promo.exclusiva && (
          <span
            title="Promo exclusiva"
            className="pointer-events-none absolute left-2 top-2 z-20 block h-9 w-9 overflow-hidden"
          >
            <img src="/logoexclusiva.webp" alt="" className="h-full w-full object-cover" draggable={false} />
          </span>
        )}

        {/* GOLD: con el logo de exclusiva se corre a la derecha. */}
        <div className={`absolute top-2 z-20 flex items-start gap-2 ${promo.exclusiva ? 'right-2' : 'left-2'}`}>
          {promo.is_gold && (
            <span className="rounded-md bg-brand px-2.5 py-1 text-xs font-bold italic text-white shadow-sm">
              GOLD
            </span>
          )}
        </div>

        {/* Cerrar */}
        <button
          onClick={() => setPromo(null)}
          aria-label="Cerrar"
          className="absolute right-3 top-3 z-20 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-brand shadow-card backdrop-blur-sm transition-colors hover:bg-white"
        >
          ✕
        </button>

        {/* Content, arriba del fondo difuminado */}
        <div className="relative z-10 flex flex-1 flex-col gap-4 overflow-y-auto p-5 pt-16 [text-shadow:0_1px_3px_rgba(35,31,26,0.5)]">
          {offerLabel && (
            <span className="inline-block max-w-full self-start truncate rounded-md bg-offer px-2 py-1 text-xs font-extrabold uppercase italic leading-tight text-ink shadow-sm">
              {offerLabel}
            </span>
          )}
          <div>
            <a
              href={`/comercio/${promo.seller.id}`}
              className={`block text-[11px] font-semibold uppercase tracking-wide text-white/70 hover:text-white ${offerLabel ? '' : 'mb-1'}`}
            >
              {promo.seller.business_name}
            </a>
            <h2 className="mt-1 font-display text-2xl font-bold leading-snug text-white">{promo.title}</h2>
            {description && (
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-white/80">{description}</p>
            )}
          </div>

          <div className="flex flex-col gap-0.5">
            {hasDiscount && (
              <span className="text-lg font-medium text-brand line-through">{fmt(promo.original_price!)}</span>
            )}
            {promo.promo_price != null && (
              <span className="font-display text-3xl font-bold leading-none text-offer">{fmt(promo.promo_price)}</span>
            )}
          </div>

          {promo.distance_m != null && (
            <div className="flex items-center gap-2 text-sm text-white/85">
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