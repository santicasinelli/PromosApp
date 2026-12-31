import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { formatDiasValidos, type PromoCardData } from '../lib/promos';
import {
  extraLocationsLabel,
  nearestSellerLocationLabel,
  sellerLocationsCount,
} from '../lib/commerceAddresses';
import { subscribeFavorites, toggleFavorite, type FavoriteState } from '../lib/favoriteStore';
import LoginPromptModal from './LoginPromptModal';

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

const formatDistance = (m: number) => {
  const rounded = Math.round(m);
  if (rounded < 1000) return `${rounded} m`;
  return `${(rounded / 1000).toFixed(1)} km`;
};

interface Sections {
  exclusive: PromoCardData[];
  featured: PromoCardData[];
  nearby: PromoCardData[];
  all: PromoCardData[];
}

function readCity(): string | null {
  const cookieMatch = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
  if (cookieMatch) return decodeURIComponent(cookieMatch[1]);
  try {
    return localStorage.getItem('promosapp_city');
  } catch {
    return null;
  }
}

/** Junta las secciones de la Home sin repetir promos (una promo = un reel). */
function collectPromos(sections: Sections): PromoCardData[] {
  const seen = new Set<string>();
  const out: PromoCardData[] = [];
  const lists = [sections.exclusive, sections.featured, sections.nearby, sections.all];
  for (const list of lists) {
    for (const promo of list ?? []) {
      if (!promo || seen.has(promo.id)) continue;
      seen.add(promo.id);
      out.push(promo);
    }
  }
  return out;
}

function FullState({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <div className="grid h-full place-items-center px-6 text-center text-white">
      <div className="max-w-xs">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand/20 text-brand ring-1 ring-brand/40">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden="true">
            <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11.14-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z" />
          </svg>
        </div>
        <h2 className="mt-4 font-display text-xl font-bold text-white">{title}</h2>
        {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-white/70">{subtitle}</p>}
        {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
      </div>
    </div>
  );
}

/**
 * Pantalla estilo Reels: cada promo ocupa el alto completo y se pasa deslizando
 * verticalmente (scroll-snap). Arriba se ve toda la info de la promo y a la
 * derecha las acciones: favorito, compartir, ver en el mapa e ir al comercio.
 */
export default function Reels() {
  const [city, setCity] = useState<string | null>(null);
  const [cityResolved, setCityResolved] = useState(false);
  const [promos, setPromos] = useState<PromoCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [favState, setFavState] = useState<FavoriteState>({
    loading: true,
    authenticated: false,
    ids: new Set(),
    favorites: [],
  });
  const [loginPromptOpen, setLoginPromptOpen] = useState(false);
  const [loginRedirect, setLoginRedirect] = useState('/reels');
  const [toast, setToast] = useState<string | null>(null);
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});

  const scrollerRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollLockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollLockedRef = useRef(false);
  const activeIndexRef = useRef(0);

  // Estado global de favoritas (compartido con el resto de la app).
  useEffect(() => {
    return subscribeFavorites((s) => setFavState({ ...s, ids: new Set(s.ids) }));
  }, []);

  useEffect(() => {
    const resolved = readCity();
    setCity(resolved);
    setCityResolved(true);
    if (!resolved) {
      setLoading(false);
      return;
    }

    let coords: { lat: number; lon: number } | null = null;
    try {
      const raw = localStorage.getItem('promosapp_coords');
      if (raw) coords = JSON.parse(raw);
    } catch {
      /* ignore */
    }

    const params = new URLSearchParams({ ciudad: resolved });
    if (coords) {
      params.set('lat', String(coords.lat));
      params.set('lon', String(coords.lon));
    }

    let cancelled = false;
    setLoading(true);
    fetch(`/api/promos?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Sections | null) => {
        if (cancelled) return;
        let list = data ? collectPromos(data) : [];
        // Link compartido (/reels?promo=ID): ese reel arranca primero.
        const wanted = new URLSearchParams(window.location.search).get('promo');
        if (wanted) {
          const idx = list.findIndex((p) => p.id === wanted);
          if (idx > 0) {
            list = [list[idx], ...list.slice(0, idx), ...list.slice(idx + 1)];
          }
        }
        setPromos(list);
        activeIndexRef.current = 0;
      })
      .catch(() => {
        if (!cancelled) setPromos([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (scrollLockTimer.current) clearTimeout(scrollLockTimer.current);
    };
  }, []);

  const scrollToIndex = useCallback(
    (target: number) => {
      const el = scrollerRef.current;
      if (!el) return false;
      const max = Math.max(0, promos.length - 1);
      const next = Math.max(0, Math.min(max, target));
      if (next === activeIndexRef.current) return false;

      activeIndexRef.current = next;
      scrollLockedRef.current = true;
      if (scrollLockTimer.current) clearTimeout(scrollLockTimer.current);
      scrollLockTimer.current = setTimeout(() => {
        scrollLockedRef.current = false;
        scrollLockTimer.current = null;
      }, 450);

      el.scrollTo({ top: next * el.clientHeight, behavior: 'smooth' });
      return true;
    },
    [promos.length],
  );

  const stepReel = useCallback(
    (direction: 1 | -1) => {
      if (scrollLockedRef.current) return false;
      return scrollToIndex(activeIndexRef.current + direction);
    },
    [scrollToIndex],
  );

  // Navegación con flechas arriba/abajo en desktop (además del scroll táctil).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      if (document.querySelector('[role="dialog"]')) return;
      const el = scrollerRef.current;
      if (!el || promos.length === 0) return;
      e.preventDefault();
      stepReel(e.key === 'ArrowDown' ? 1 : -1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [promos.length, stepReel]);

  // Un gesto = un reel. Se intercepta la rueda/trackpad y el swipe táctil para
  // que la fuerza o la inercia del gesto no puedan saltar varios reels.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const WHEEL_IDLE_MS = 140;
    const WHEEL_STEP_THRESHOLD = 24;
    let lastWheelAt = 0;
    let wheelConsumed = false;
    let wheelDelta = 0;

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      const now = performance.now();
      if (now - lastWheelAt > WHEEL_IDLE_MS) {
        wheelConsumed = false;
        wheelDelta = 0;
      }
      lastWheelAt = now;
      if (scrollLockedRef.current || wheelConsumed) return;

      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      const deltaY = e.deltaY * unit;
      if (deltaY === 0 || Math.abs(deltaY) < Math.abs(e.deltaX)) return;

      wheelDelta += deltaY;
      if (Math.abs(wheelDelta) < WHEEL_STEP_THRESHOLD) return;

      const direction: 1 | -1 = wheelDelta > 0 ? 1 : -1;
      wheelConsumed = true;
      wheelDelta = 0;
      stepReel(direction);
    };

    const TOUCH_STEP_THRESHOLD = 24;
    let touchStart: { x: number; y: number } | null = null;
    let touchHandled = false;

    const onTouchStart = (e: TouchEvent) => {
      touchHandled = false;
      if (e.touches.length !== 1) {
        touchStart = null;
        return;
      }
      const t = e.touches[0];
      touchStart = { x: t.clientX, y: t.clientY };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchStart || e.touches.length !== 1) return;
      if (touchHandled) {
        if (e.cancelable) e.preventDefault();
        return;
      }
      const t = e.touches[0];
      const dx = t.clientX - touchStart.x;
      const dy = t.clientY - touchStart.y;
      if (Math.abs(dy) < TOUCH_STEP_THRESHOLD || Math.abs(dy) < Math.abs(dx)) return;
      if (e.cancelable) e.preventDefault();
      touchHandled = true;
      stepReel(dy < 0 ? 1 : -1);
    };

    const onTouchEnd = () => {
      touchStart = null;
      touchHandled = false;
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [stepReel]);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }

  function handleScroll() {
    const el = scrollerRef.current;
    if (!el || scrollLockedRef.current) return;
    const height = el.clientHeight || 1;
    const idx = Math.max(0, Math.min(promos.length - 1, Math.round(el.scrollTop / height)));
    activeIndexRef.current = idx;
  }

  function toggleDetails(id: string) {
    setExpandedDetails((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleLike(promo: PromoCardData) {
    if (favState.loading) return;
    if (!favState.authenticated) {
      setLoginRedirect(`/reels?promo=${encodeURIComponent(promo.id)}`);
      setLoginPromptOpen(true);
      return;
    }
    const wasFav = favState.ids.has(promo.id);
    void toggleFavorite(promo).then((ok) => {
      if (!ok) showToast('No se pudo actualizar favoritos');
      else showToast(wasFav ? 'Quitado de favoritos' : 'Agregado a favoritos');
    });
  }

  async function handleShare(promo: PromoCardData) {
    const url = `${window.location.origin}/reels?promo=${encodeURIComponent(promo.id)}`;
    const shareData = {
      title: `${promo.title} — PromosApp`,
      text: `${promo.title} en ${promo.seller.business_name}`,
      url,
    };

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        throw new Error('Clipboard no disponible');
      }
      showToast('Link copiado al portapapeles');
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        showToast('Link copiado al portapapeles');
      } catch {
        showToast('No se pudo compartir');
      }
    }
  }

  const rootStyle = { height: '100dvh' };

  if (!cityResolved || (city && loading)) {
    return (
      <div className="w-full bg-[#0b0a09]" style={rootStyle}>
        <div className="mx-auto grid h-full w-full max-w-[440px] place-items-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/25 border-t-brand" aria-label="Cargando reels" />
        </div>
      </div>
    );
  }

  if (!city) {
    return (
      <div className="w-full bg-[#0b0a09]" style={rootStyle}>
        <div className="mx-auto h-full w-full max-w-[440px]">
          <FullState
            title="Elegí tu ciudad para ver los reels"
            subtitle="Con tu ciudad te mostramos las promociones que tenés cerca."
          >
            <button
              type="button"
              className="btn-primary"
              onClick={() => window.dispatchEvent(new CustomEvent('promosapp:open-city-modal'))}
            >
              Elegir ciudad
            </button>
          </FullState>
        </div>
      </div>
    );
  }

  if (promos.length === 0) {
    return (
      <div className="w-full bg-[#0b0a09]" style={rootStyle}>
        <div className="mx-auto h-full w-full max-w-[440px]">
          <FullState
            title="Todavía no hay reels en tu ciudad"
            subtitle={`No encontramos promociones activas en ${city} por ahora.`}
          >
            <a href="/" className="btn-primary">
              Ir al inicio
            </a>
          </FullState>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-[#0b0a09]" style={rootStyle}>
      <div className="relative mx-auto h-full w-full max-w-[440px] overflow-hidden bg-black sm:border-x sm:border-white/10">
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          className="h-full w-full touch-pan-x snap-y snap-mandatory overflow-y-auto overscroll-contain"
          role="region"
          aria-label="Reels de promociones"
        >
          {promos.map((promo, i) => {
            const offerLabel = promo.offer_label?.trim();
            const description = promo.description?.trim();
            const hasDiscount =
              promo.original_price != null &&
              promo.promo_price != null &&
              promo.original_price > promo.promo_price;
            const isFav = favState.ids.has(promo.id);
            const detailsOpen = !!expandedDetails[promo.id];
            const locationLabel = promo.seller.online
              ? 'Online'
              : nearestSellerLocationLabel(promo.seller) || promo.seller.city || '';
            const extraLocations = promo.seller.online
              ? null
              : extraLocationsLabel(sellerLocationsCount(promo.seller));

            return (
              <article
                key={promo.id}
                aria-roledescription="slide"
                aria-label={`${i + 1} de ${promos.length}: ${promo.title}`}
                className="relative h-full w-full shrink-0 snap-start snap-always overflow-hidden bg-ink"
              >
                {/* Foto de la promo a pantalla completa */}
                {promo.image_url ? (
                  <img
                    src={promo.image_url}
                    alt={promo.title}
                    className="absolute inset-0 h-full w-full object-cover"
                    loading={i === 0 ? 'eager' : 'lazy'}
                    draggable={false}
                  />
                ) : (
                  <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-brand-dark via-brand to-ink p-8 text-center">
                    {offerLabel ? (
                      <span className="font-display text-5xl font-extrabold uppercase italic leading-tight text-white/90">
                        {offerLabel}
                      </span>
                    ) : (
                      <span className="text-white/70">Sin imagen</span>
                    )}
                  </div>
                )}

                {/* Degradado inferior para que se lea la info sobre la foto */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-2/3 bg-gradient-to-t from-black/95 via-black/70 to-transparent" />

                {/* Sello de exclusiva: arriba a la izquierda */}
                {promo.exclusiva && (
                  <img
                    src="/exclusiva.webp"
                    alt="Exclusiva"
                    className="pointer-events-none absolute left-4 top-[calc(env(safe-area-inset-top,0px)+1rem)] z-20 h-8 w-auto object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
                  />
                )}

                {/* Información de la promo, abajo sobre la imagen */}
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 z-20 pl-4 pr-[4.5rem] pt-10"
                  style={{ paddingBottom: 'var(--dock-space)' }}
                >
                  <div className="pointer-events-auto">
                    {offerLabel && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-block max-w-full truncate rounded-md bg-brand px-2.5 py-0.5 text-xs font-extrabold uppercase italic leading-tight text-white shadow-sm">
                          {offerLabel}
                        </span>
                      </div>
                    )}

                    <div className={`${offerLabel ? 'mt-2' : ''} flex items-center gap-2`}>
                      {promo.seller.logo_url && (
                        <img
                          src={promo.seller.logo_url}
                          alt=""
                          className="h-7 w-7 shrink-0 rounded-md object-cover ring-1 ring-white/30"
                          loading="lazy"
                          draggable={false}
                        />
                      )}
                      <a
                        href={`/comercio/${promo.seller.id}`}
                        className="min-w-0 truncate text-sm font-semibold text-white/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] hover:underline"
                      >
                        {promo.seller.business_name}
                      </a>
                      {promo.distance_m != null && (
                        <span className="shrink-0 text-[11px] font-medium text-white/75 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]">
                          {formatDistance(promo.distance_m)}
                          {extraLocations ? ` · ${extraLocations}` : ''}
                        </span>
                      )}
                    </div>

                    <h2 className="mt-1.5 font-display text-[22px] font-bold leading-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
                      {promo.title}
                    </h2>

                    {(promo.promo_price != null || promo.original_price != null) && (
                      <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        {promo.promo_price != null && (
                          <span className="font-display text-[28px] font-extrabold leading-none text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
                            {fmt(promo.promo_price)}
                          </span>
                        )}
                        {hasDiscount && (
                          <span className="text-sm font-medium text-white/65 line-through decoration-brand decoration-2">
                            {fmt(promo.original_price!)}
                          </span>
                        )}
                      </div>
                    )}

                    {detailsOpen && (
                      <div
                        id={`reel-details-${promo.id}`}
                        className="mt-1.5 flex flex-col gap-1 text-[11px] font-medium leading-snug text-white/85"
                      >
                        {description && (
                          <p className="line-clamp-2 text-[13px] leading-snug text-white/80">
                            {description}
                          </p>
                        )}
                        {locationLabel && (
                          <span className="flex items-start gap-1">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="mt-px h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            >
                              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                              <circle cx="12" cy="10" r="3" />
                            </svg>
                            <span>
                              {locationLabel}
                              {extraLocations ? ` · ${extraLocations}` : ''}
                            </span>
                          </span>
                        )}
                        <span>Días válidos: {formatDiasValidos(promo.dias_validos)}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleDetails(promo.id)}
                      aria-expanded={detailsOpen}
                      aria-controls={`reel-details-${promo.id}`}
                      className="mt-1.5 inline-flex text-[12px] font-semibold text-white/85 underline decoration-white/40 underline-offset-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] transition-colors hover:text-white active:text-white/70"
                    >
                      {detailsOpen ? 'Ver menos' : 'Ver más...'}
                    </button>
                  </div>
                </div>

                {/* Acciones a la derecha (solo iconos) */}
                <div className="absolute bottom-[var(--dock-space)] right-3 z-20 flex flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleLike(promo)}
                    aria-pressed={isFav}
                    aria-label={isFav ? 'Quitar de favoritos' : 'Agregar a favoritos'}
                    title={isFav ? 'Quitar de favoritos' : 'Agregar a favoritos'}
                    className={`grid h-12 w-12 place-items-center rounded-full drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] transition-all duration-150 hover:scale-105 active:scale-90 ${
                      isFav ? 'text-brand' : 'text-white'
                    }`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-6 w-6"
                      fill={isFav ? 'currentColor' : 'none'}
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShare(promo)}
                    aria-label={`Compartir ${promo.title}`}
                    title="Compartir"
                    className="grid h-12 w-12 place-items-center rounded-full text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] transition-all duration-150 hover:scale-105 active:scale-90"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-6 w-6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <circle cx="18" cy="5" r="3" />
                      <circle cx="6" cy="12" r="3" />
                      <circle cx="18" cy="19" r="3" />
                      <line x1="8.59" x2="15.42" y1="13.51" y2="17.49" />
                      <line x1="15.41" x2="8.59" y1="6.51" y2="10.49" />
                    </svg>
                  </button>

                  {promo.seller.online !== true && (
                    <a
                      href={`/mapa?seller=${encodeURIComponent(promo.seller.id)}`}
                      aria-label={`Ver ${promo.title} en el mapa`}
                      title="Ver en el mapa"
                      className="grid h-12 w-12 place-items-center rounded-full text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] transition-all duration-150 hover:scale-105 active:scale-90"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-6 w-6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                        <circle cx="12" cy="10" r="3" />
                      </svg>
                    </a>
                  )}

                  <a
                    href={`/comercio/${promo.seller.id}`}
                    aria-label={`Ver el comercio ${promo.seller.business_name}`}
                    title="Ver comercio"
                    className="grid h-12 w-12 place-items-center rounded-full text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] transition-all duration-150 hover:scale-105 active:scale-90"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-6 w-6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M3 9h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9Z" />
                      <path d="m3 9 2.45-4.9A2 2 0 0 1 7.24 3h9.52a2 2 0 0 1 1.8 1.1L21 9" />
                      <path d="M12 3v6" />
                    </svg>
                  </a>
                </div>
              </article>
            );
          })}
        </div>

        {/* Toast de acciones (link copiado, favorito, etc.) */}
        {toast && (
          <div
            role="status"
            className="pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink/95 px-4 py-2 text-xs font-semibold text-white shadow-lg ring-1 ring-white/15"
            style={{ top: 'calc(1rem + env(safe-area-inset-top))' }}
          >
            {toast}
          </div>
        )}
      </div>

      <LoginPromptModal
        open={loginPromptOpen}
        onClose={() => setLoginPromptOpen(false)}
        redirectTo={loginRedirect}
      />
    </div>
  );
}
