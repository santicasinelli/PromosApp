import { useEffect, useState } from 'react';
import type { PromoCardData } from '../lib/promos';

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

/**
 * Panel lateral derecho (Drawer/Offcanvas) que se abre al clickear una promo
 * en la Home, sin navegar a otra página (flujo 4 del brief).
 */
export default function PromoDrawer() {
  const [promo, setPromo] = useState<PromoCardData | null>(null);

  useEffect(() => {
    const handler = (e: Event) => setPromo((e as CustomEvent<PromoCardData>).detail);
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

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={`Detalle de ${promo.title}`}>
      <div className="absolute inset-0 bg-ink/40" onClick={() => setPromo(null)} />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col overflow-y-auto bg-white shadow-xl">
        <div className="relative aspect-[4/3] w-full bg-sand-200">
          {promo.image_url && (
            <img src={promo.image_url} alt={promo.title} className="h-full w-full object-cover" />
          )}
          <button
            onClick={() => setPromo(null)}
            aria-label="Cerrar"
            className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-ink shadow-card"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 p-5">
          <div>
            <a
              href={`/comercio/${promo.seller.id}`}
              className="text-sm font-medium text-brand hover:underline"
            >
              {promo.seller.business_name}
            </a>
            <h2 className="mt-1 font-display text-2xl font-700 leading-snug">{promo.title}</h2>
          </div>

          <div className="flex items-baseline gap-3">
            {promo.promo_price != null && (
              <span className="font-display text-3xl font-700 text-brand">{fmt(promo.promo_price)}</span>
            )}
            {hasDiscount && (
              <span className="text-lg text-ink-soft/70 line-through">{fmt(promo.original_price!)}</span>
            )}
          </div>

          <div className="mt-auto flex flex-col gap-2 pt-4">
            <a href={`/mapa?seller=${promo.seller.id}`} className="btn-secondary w-full">
              Ver en mapa
            </a>
            <a href={`/comercio/${promo.seller.id}`} className="btn-primary w-full">
              Ver perfil del comercio
            </a>
          </div>
        </div>
      </aside>
    </div>
  );
}
