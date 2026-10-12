import { useEffect, useRef, useState } from 'react';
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
 *
 * Al abrir se ve la imagen con la parte inferior difuminada y parte de los
 * datos; al hacer scroll la imagen se difumina y terminan de subir todos los
 * datos.
 */
export default function PromoDrawer() {
  const [promo, setPromo] = useState<PromoCardData | null>(null);
  const [fromMap, setFromMap] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isDark, setIsDark] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<PromoCardData & { fromMap?: boolean }>).detail;
      setPromo(detail);
      setFromMap(Boolean(detail.fromMap));
      setProgress(0);
      scrollRef.current?.scrollTo({ top: 0 });
    };
    window.addEventListener('promosapp:open-promo', handler);
    return () => window.removeEventListener('promosapp:open-promo', handler);
  }, []);

  // Decide si el difuminado de la imagen debe ser claro (texto oscuro) u
  // oscuro (texto blanco), según la luminosidad promedio de la foto. Si no se
  // puede leer la imagen (CORS, error), se queda con el modo claro actual.
  useEffect(() => {
    if (!promo?.image_url) return;
    let cancelled = false;
    setIsDark(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = 16;
        const h = Math.max(1, Math.round((16 * img.naturalHeight) / img.naturalWidth));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) {
          sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        }
        const avg = sum / (data.length / 4) / 255;
        if (!cancelled) setIsDark(avg < 0.5);
      } catch {
        if (!cancelled) setIsDark(false);
      }
    };
    img.src = promo.image_url;
    return () => {
      cancelled = true;
    };
  }, [promo]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setPromo(null);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    setProgress(max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0);
  }

  if (!promo) return null;

  const hasDiscount =
    promo.original_price != null && promo.promo_price != null && promo.original_price > promo.promo_price;
  const offerLabel = promo.offer_label?.trim();
  const description = promo.description?.trim();

  const blur = progress * 12;
  const overlay = progress * 0.45;

  return (
    <div className="fixed inset-0 z-40 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={`Detalle de ${promo.title}`}>
      <div className="absolute inset-0 bg-ink/40" onClick={() => setPromo(null)} />
      <div
        className="relative w-full rounded-card bg-white shadow-xl"
        style={{ aspectRatio: '3 / 4', maxWidth: 'min(28rem, 67.5vh)' }}
      >
        <aside className="relative isolate flex h-full w-full flex-col overflow-hidden rounded-card bg-white">
        {/* Fondo: la imagen de la promo. Al principio nítida en la parte
            superior; al hacer scroll se va difuminando. */}
        <div className="absolute inset-0 overflow-hidden">
          {promo.image_url && (
            <img
              src={promo.image_url}
              alt=""
              className="h-full w-full object-cover object-top transition-[filter] duration-150"
              style={{ filter: `blur(${blur}px)` }}
            />
          )}
        </div>

        {/* Aclarado/oscurecido parejo que crece con el scroll */}
        <div className={`absolute inset-0 ${isDark ? 'bg-ink' : 'bg-white'}`} style={{ opacity: overlay }} />

        {/* Base difuminada desde el inicio (vista inicial): clara con texto
            oscuro, u oscura con texto blanco según la imagen. */}
        <div className={`pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t to-transparent ${
          isDark ? 'from-ink/90 via-ink/35' : 'from-white/90 via-white/35'
        }`} />

        {/* Logo de exclusiva: cuadro pegado a la esquina superior izquierda. */}
        {promo.exclusiva && (
          <span
            title="Promo exclusiva"
            className="pointer-events-none absolute left-2 top-2 z-20 block h-9 w-9 overflow-hidden"
          >
            <img src="/logoexclusiva.webp" alt="" className="h-full w-full object-cover" draggable={false} />
          </span>
        )}

        {/* Badge de oferta: centrado y pegado al borde superior de la vista. */}
        {offerLabel && (
          <span className="absolute left-1/2 top-0 z-20 inline-block max-w-[calc(100%-3rem)] -translate-x-1/2 truncate rounded-b-md rounded-t-none bg-offer px-2 py-1 text-xs font-extrabold uppercase italic leading-tight text-ink shadow-sm">
            {offerLabel}
          </span>
        )}

        {/* GOLD: siempre arriba a la derecha para no pisarse con el badge u
            otro logo. */}
        <div className="absolute right-2 top-2 z-20 flex items-start gap-2">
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

        {/* Content, arriba del fondo. El scroll del contenedor maneja la
            difuminación de la imagen (onScroll). */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="relative z-10 flex flex-1 flex-col gap-4 overflow-y-auto p-5"
        >
          {/* Espacio de la imagen al inicio: garantiza scroll para que la
              vista inicial muestre la foto con la base difuminada y, al hacer
              scroll, la imagen se difumine y suban todos los datos. */}
          <div aria-hidden className="h-[55vh] shrink-0" />
          <div>
            <div className="mb-1 flex items-center gap-2">
            {promo.seller.logo_url && (
              <img
                src={promo.seller.logo_url}
                alt=""
                className="h-6 w-6 rounded-md object-cover ring-1 ring-sand-300 sm:h-7 sm:w-7"
                loading="lazy"
                draggable={false}
              />
            )}
            <a
              href={`/comercio/${promo.seller.id}`}
              className={`min-w-0 flex-1 truncate text-[13px] font-semibold tracking-wide sm:text-[15px] ${
                isDark ? 'text-white/90 hover:text-white' : 'text-ink hover:text-brand'
              }`}
            >
              {promo.seller.business_name}
            </a>
          </div>
            <h2 className={`mt-1 font-display text-2xl font-bold leading-snug ${isDark ? 'text-white' : 'text-ink'}`}>{promo.title}</h2>
            {description && (
              <p className={`mt-2 whitespace-pre-line text-sm leading-relaxed ${isDark ? 'text-white/75' : 'text-ink-soft'}`}>{description}</p>
            )}
          </div>

          <div className="flex flex-col gap-0.5">
            {hasDiscount && (
              <span className={`text-lg font-medium line-through decoration-brand decoration-2 ${isDark ? 'text-white/60' : 'text-ink-soft/60'}`}>{fmt(promo.original_price!)}</span>
            )}
            {promo.promo_price != null && (
              <span className="font-display text-3xl font-bold leading-none text-brand">{fmt(promo.promo_price)}</span>
            )}
          </div>

          <div className="mt-auto flex flex-col gap-2 pt-4">
            {!fromMap && promo.seller.online !== true && (
              <a href={`/mapa?seller=${promo.seller.id}`} className="btn-secondary w-full border-brand text-brand hover:bg-brand/5">
                Ver en mapa{promo.distance_m != null ? ` (${formatDistance(promo.distance_m)})` : ''}
              </a>
            )}
            <a href={`/comercio/${promo.seller.id}`} className="btn-primary w-full">
              Ver perfil del comercio
            </a>
          </div>
        </div>
      </aside>
      </div>
    </div>
  );
}