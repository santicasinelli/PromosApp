import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import { estadoDiasSemana, fechasDiasValidos, formatDiasValidos, type PromoCardData } from '../lib/promos';
import { sellerAddressLabels } from '../lib/commerceAddresses';
import type { PromoOrigin } from '../lib/promoTransition';
import { subscribeFavorites, toggleFavorite } from '../lib/favoriteStore';
import LoginPromptModal from './LoginPromptModal';
import PromoCardReact from './PromoCardReact';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

const formatDistance = (m: number) => {
  const rounded = Math.round(m);
  if (rounded < 1000) return `${rounded} m`;
  return `${(rounded / 1000).toFixed(1)} km`;
};

/** Detalle de `promosapp:open-promo`: la promo + desde dónde se abrió (para
 * animar la expansión desde la card clickeada; el mapa manda la fila del popup)
 * y si venimos del mapa. */
type OpenPromoDetail = PromoCardData & {
  fromMap?: boolean;
  origin?: PromoOrigin | null;
};

const OPEN_MS = 460;
const CLOSE_MS = 300;
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_IN = 'cubic-bezier(0.4, 0, 0.2, 1)';
const CARD_RADIUS = 14;
const HERO_RADIUS = 22;

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** El rectángulo de origen sigue siendo visible en el viewport (por ejemplo,
 * si no rotaron el teléfono ni se movió la página entre abrir y cerrar). */
function originIsVisible(org: PromoOrigin | null | undefined): org is PromoOrigin {
  const c = org?.card;
  if (!c || c.width <= 8 || c.height <= 8) return false;
  return (
    c.top < window.innerHeight &&
    c.top + c.height > 0 &&
    c.left < window.innerWidth &&
    c.left + c.width > 0
  );
}

/**
 * Clon temporal de la foto que viaja desde la card hasta el hero del detalle
 * (y de vuelta al cerrar). Va `position: fixed` pegado al viewport con las
 * mismas coordenadas que devuelve `getBoundingClientRect()`.
 */
function makeHeroClone(
  src: string,
  rect: { left: number; top: number; width: number; height: number },
  radius: number,
) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.draggable = false;
  img.setAttribute('aria-hidden', 'true');
  img.className = 'promo-hero-clone';
  Object.assign(img.style, {
    position: 'fixed',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    objectFit: 'cover',
    objectPosition: 'center',
    borderRadius: `${radius}px`,
    zIndex: '20',
    pointerEvents: 'none',
    boxShadow: '0 18px 40px -18px rgba(35, 31, 26, 0.45)',
  });
  return img;
}

/**
 * Vista expandida de una promo, al estilo de una ficha de producto:
 * imagen arriba, hoja blanca con toda la información debajo y botón "Volver".
 *
 * Al abrir, la card clickeada "se acerca a la pantalla": el panel crece desde
 * el rectángulo de la card hasta ocupar toda la pantalla (móvil) o una ficha
 * centrada (escritorio), y la foto vuela desde la miniatura hasta el hero.
 * Al cerrar se hace el camino inverso. Con `prefers-reduced-motion` se muestra
 * y oculta sin animación.
 */
export default function PromoDrawer() {
  const [promo, setPromo] = useState<PromoCardData | null>(null);
  const [fromMap, setFromMap] = useState(false);
  const [fav, setFav] = useState(false);
  const [auth, setAuth] = useState(false);
  const [loginPromptOpen, setLoginPromptOpen] = useState(false);
  const [loginRedirect, setLoginRedirect] = useState('/');
  const [shared, setShared] = useState(false);
  const [moreFromSeller, setMoreFromSeller] = useState<PromoCardData[]>([]);
  const [recommended, setRecommended] = useState<PromoCardData[]>([]);

  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const heroBoxRef = useRef<HTMLDivElement>(null);
  const heroImgRef = useRef<HTMLImageElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const originRef = useRef<PromoOrigin | null>(null);
  const animsRef = useRef<Animation[]>([]);
  const openGenRef = useRef(0);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const sharedTimerRef = useRef<number | null>(null);
  const promoRef = useRef<PromoCardData | null>(null);
  const skipIntroRef = useRef(false);
  const cityPromosRef = useRef<Map<string, PromoCardData[]>>(new Map());

  // Favoritas: se re-suscribe cada vez que cambia la promo abierta.
  useEffect(() => {
    return subscribeFavorites((s) => {
      setFav(promo ? s.ids.has(promo.id) : false);
      setAuth(s.authenticated);
    });
  }, [promo?.id]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<OpenPromoDetail>).detail;
      if (!detail?.id) return;
      if (sharedTimerRef.current) window.clearTimeout(sharedTimerRef.current);
      closingRef.current = false;
      // Si el detalle ya estaba abierto (click en una promo recomendada),
      // cambiamos el contenido sin repetir la animación de expansión.
      skipIntroRef.current = promoRef.current !== null;
      promoRef.current = detail;
      originRef.current = detail.origin ?? null;
      setShared(false);
      setLoginPromptOpen(false);
      setPromo(detail);
      setFromMap(Boolean(detail.fromMap));
    };
    window.addEventListener('promosapp:open-promo', handler);
    return () => window.removeEventListener('promosapp:open-promo', handler);
  }, []);

  // Promos relacionadas: más del mismo comercio y recomendadas de la misma
  // ciudad del usuario (aleatorias). Se piden una vez por ciudad y se guardan
  // en memoria para no repetir el fetch al cambiar de promo dentro del detalle.
  useEffect(() => {
    if (!promo) {
      setMoreFromSeller([]);
      setRecommended([]);
      return;
    }
    const promoId = promo.id;
    const sellerId = promo.seller.id;

    const city = (() => {
      const m = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
      if (m) {
        try {
          return decodeURIComponent(m[1]);
        } catch {
          return m[1];
        }
      }
      try {
        return localStorage.getItem('promosapp_city') || promo.seller.city || null;
      } catch {
        return promo.seller.city || null;
      }
    })();
    if (!city) {
      setMoreFromSeller([]);
      setRecommended([]);
      return;
    }

    let cancelled = false;
    const apply = (all: PromoCardData[]) => {
      if (cancelled) return;
      const sameSeller = all.filter((p) => p.id !== promoId && p.seller.id === sellerId);
      setMoreFromSeller(sameSeller);

      const pool = all.filter((p) => p.id !== promoId && p.seller.id !== sellerId);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      setRecommended(pool.slice(0, 8));
    };

    const cached = cityPromosRef.current.get(city);
    if (cached) {
      apply(cached);
      return;
    }

    fetch(`/api/search?ciudad=${encodeURIComponent(city)}&limite=100`)
      .then((r) => (r.ok ? r.json() : null))
      .then((rows) => {
        if (cancelled || !Array.isArray(rows)) return;
        const byId = new Map<string, PromoCardData>();
        for (const p of rows as PromoCardData[]) {
          if (p?.id && !byId.has(p.id)) byId.set(p.id, p);
        }
        const unique = [...byId.values()];
        cityPromosRef.current.set(city, unique);
        apply(unique);
      })
      .catch(() => {
        if (!cancelled) {
          setMoreFromSeller([]);
          setRecommended([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [promo?.id, promo?.seller.id]);

  // Bloquea el scroll de la página de fondo mientras el detalle está abierto.
  const isOpen = Boolean(promo);
  useEffect(() => {
    if (!isOpen) return;
    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
    };
  }, [isOpen]);

  // Con ViewTransitions (Astro ClientRouter) el body se reemplaza sin desmontar
  // el componente React: si el usuario navega desde el detalle ("Ver perfil del
  // comercio"), hay que soltar el bloqueo de scroll antes del swap para que la
  // página nueva no quede sin scroll.
  useEffect(() => {
    const unlockScroll = () => {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    };
    document.addEventListener('astro:before-swap', unlockScroll);
    window.addEventListener('pagehide', unlockScroll);
    return () => {
      document.removeEventListener('astro:before-swap', unlockScroll);
      window.removeEventListener('pagehide', unlockScroll);
    };
  }, []);

  // Animación de apertura: FLIP del panel + vuelo de la foto desde la card.
  const promoId = promo?.id ?? null;
  const promoImage = promo?.image_url ?? null;
  useIsoLayoutEffect(() => {
    if (!promoId) return;
    const root = rootRef.current;
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (!root || !panel || !backdrop) return;

    // Cada promo nueva arranca desde arriba del scroll.
    if (scrollRef.current) scrollRef.current.scrollTop = 0;

    // Limpia restos de una apertura anterior.
    animsRef.current.forEach((a) => {
      try {
        a.cancel();
      } catch {
        /* ignore */
      }
    });
    animsRef.current = [];
    root.querySelectorAll('.promo-hero-clone').forEach((n) => n.remove());
    const img = heroImgRef.current;
    const box = heroBoxRef.current;
    if (img) img.style.opacity = '';
    if (box) {
      box.style.backgroundColor = '';
      box.style.boxShadow = '';
    }
    panel.style.transformOrigin = '';

    // Foco en el panel (sin anillo visible) para que el teclado arranque
    // dentro del detalle y el primer Tab caiga en "Volver".
    panel.focus({ preventScroll: true });

    // Cambio de promo con el detalle ya abierto: sin animación de expansión.
    if (skipIntroRef.current) {
      skipIntroRef.current = false;
      return;
    }

    if (prefersReducedMotion()) return;

    const gen = ++openGenRef.current;
    const fr = panel.getBoundingClientRect();
    const heroRect = box?.getBoundingClientRect() ?? img?.getBoundingClientRect() ?? null;
    const org = originRef.current;
    const canUseOrigin = originIsVisible(org) && fr.width > 0 && fr.height > 0;

    const backdropAnim = backdrop.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 240,
      easing: 'ease-out',
      fill: 'both',
    });
    animsRef.current.push(backdropAnim);

    let cloneAnim: Animation | null = null;

    if (canUseOrigin && org) {
      const { card, img: orgImg } = org;
      const sx = card.width / fr.width;
      const sy = card.height / fr.height;
      const tx = card.left - fr.left;
      const ty = card.top - fr.top;
      const finalRadius = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0;
      // Radio inicial en unidades locales para que en pantalla se vea como el
      // borde redondeado de la card (14px) aunque el panel esté escalado.
      const startRadius = CARD_RADIUS / Math.max(0.2, Math.min(sx, sy));
      panel.style.transformOrigin = 'top left';

      animsRef.current.push(
        panel.animate(
          [
            {
              transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})`,
              borderRadius: `${startRadius}px`,
              opacity: 0,
            },
            { opacity: 1, offset: 0.16 },
            { transform: 'translate(0px, 0px) scale(1, 1)', borderRadius: `${finalRadius}px`, opacity: 1 },
          ],
          { duration: OPEN_MS, easing: EASE_OUT, fill: 'both' },
        ),
      );

      if (img && box && promoImage && heroRect && orgImg && orgImg.width > 4 && orgImg.height > 4) {
        // La foto real queda oculta y el fondo del hero transparente mientras
        // vuela el clon, para no ver dos imágenes superpuestas.
        img.style.opacity = '0';
        box.style.backgroundColor = 'transparent';
        box.style.boxShadow = 'none';

        const clone = makeHeroClone(promoImage, orgImg, CARD_RADIUS);
        root.appendChild(clone);
        cloneAnim = clone.animate(
          [
            {
              left: `${orgImg.left}px`,
              top: `${orgImg.top}px`,
              width: `${orgImg.width}px`,
              height: `${orgImg.height}px`,
              borderRadius: `${CARD_RADIUS}px`,
            },
            {
              left: `${heroRect.left}px`,
              top: `${heroRect.top}px`,
              width: `${heroRect.width}px`,
              height: `${heroRect.height}px`,
              borderRadius: `${HERO_RADIUS}px`,
            },
          ],
          { duration: OPEN_MS, easing: EASE_OUT, fill: 'both' },
        );
        animsRef.current.push(cloneAnim);

        const reveal = () => {
          if (openGenRef.current !== gen) return;
          if (img) img.style.opacity = '';
          if (box) {
            box.style.backgroundColor = '';
            box.style.boxShadow = '';
          }
          clone.remove();
        };
        cloneAnim.finished.then(reveal).catch(reveal);
      }
    } else {
      panel.style.transformOrigin = 'center';
      animsRef.current.push(
        panel.animate(
          [
            { transform: 'scale(0.93)', opacity: 0 },
            { transform: 'scale(1)', opacity: 1 },
          ],
          { duration: 320, easing: EASE_OUT, fill: 'both' },
        ),
      );
    }

    // Al terminar, libera las animaciones del panel/backdrop (el clon se quita
    // en `reveal`) para que no quede un `transform` colgado sobre el panel.
    const settled = animsRef.current.filter((a) => a !== cloneAnim);
    Promise.allSettled(settled.map((a) => a.finished)).then(() => {
      if (openGenRef.current !== gen || closingRef.current) return;
      settled.forEach((a) => {
        try {
          a.cancel();
        } catch {
          /* ignore */
        }
      });
      animsRef.current = animsRef.current.filter((a) => settled.indexOf(a) === -1);
    });

    return () => {
      animsRef.current.forEach((a) => {
        try {
          a.cancel();
        } catch {
          /* ignore */
        }
      });
      animsRef.current = [];
      root.querySelectorAll('.promo-hero-clone').forEach((n) => n.remove());
      if (img) img.style.opacity = '';
      if (box) {
        box.style.backgroundColor = '';
        box.style.boxShadow = '';
      }
      panel.style.transformOrigin = '';
    };
  }, [promoId, promoImage]);

  const finishClose = useCallback(() => {
    closingRef.current = false;
    originRef.current = null;
    promoRef.current = null;
    skipIntroRef.current = false;
    setPromo(null);
  }, []);

  const requestClose = useCallback(() => {
    if (!promo || closingRef.current) return;
    const root = rootRef.current;
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    const img = heroImgRef.current;
    const box = heroBoxRef.current;

    // Cancela una apertura todavía en curso antes de medir.
    animsRef.current.forEach((a) => {
      try {
        a.cancel();
      } catch {
        /* ignore */
      }
    });
    animsRef.current = [];
    openGenRef.current += 1;
    root?.querySelectorAll('.promo-hero-clone').forEach((n) => n.remove());
    if (img) img.style.opacity = '';
    if (box) {
      box.style.backgroundColor = '';
      box.style.boxShadow = '';
    }
    if (panel) panel.style.transformOrigin = '';

    if (!root || !panel || !backdrop || prefersReducedMotion()) {
      finishClose();
      return;
    }

    closingRef.current = true;

    const fr = panel.getBoundingClientRect();
    const heroRect = box?.getBoundingClientRect() ?? img?.getBoundingClientRect() ?? null;
    const org = originRef.current;
    const canUseOrigin = originIsVisible(org) && fr.width > 0 && fr.height > 0;

    backdrop.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: CLOSE_MS,
      easing: 'ease-in',
      fill: 'both',
    });

    panel.querySelectorAll<HTMLElement>('[data-drawer-fade]').forEach((el) => {
      el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], {
        duration: 140,
        easing: 'ease-in',
        fill: 'both',
      });
    });

    if (canUseOrigin && org) {
      const { card, img: orgImg } = org;
      const sx = card.width / fr.width;
      const sy = card.height / fr.height;
      const tx = card.left - fr.left;
      const ty = card.top - fr.top;
      const finalRadius = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0;
      const endRadius = CARD_RADIUS / Math.max(0.2, Math.min(sx, sy));
      panel.style.transformOrigin = 'top left';

      panel.animate(
        [
          { transform: 'translate(0px, 0px) scale(1, 1)', borderRadius: `${finalRadius}px`, opacity: 1 },
          {
            transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})`,
            borderRadius: `${endRadius}px`,
            opacity: 1,
            offset: 0.82,
          },
          {
            transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})`,
            borderRadius: `${endRadius}px`,
            opacity: 0,
          },
        ],
        { duration: CLOSE_MS, easing: EASE_IN, fill: 'both' },
      );

      if (img && box && promo.image_url && heroRect && orgImg && orgImg.width > 4 && orgImg.height > 4) {
        img.style.opacity = '0';
        box.style.backgroundColor = 'transparent';
        box.style.boxShadow = 'none';

        const clone = makeHeroClone(promo.image_url, heroRect, HERO_RADIUS);
        root.appendChild(clone);
        clone.animate(
          [
            {
              left: `${heroRect.left}px`,
              top: `${heroRect.top}px`,
              width: `${heroRect.width}px`,
              height: `${heroRect.height}px`,
              borderRadius: `${HERO_RADIUS}px`,
              opacity: 1,
            },
            {
              left: `${orgImg.left}px`,
              top: `${orgImg.top}px`,
              width: `${orgImg.width}px`,
              height: `${orgImg.height}px`,
              borderRadius: `${CARD_RADIUS}px`,
              opacity: 1,
              offset: 0.86,
            },
            {
              left: `${orgImg.left}px`,
              top: `${orgImg.top}px`,
              width: `${orgImg.width}px`,
              height: `${orgImg.height}px`,
              borderRadius: `${CARD_RADIUS}px`,
              opacity: 0,
            },
          ],
          { duration: CLOSE_MS, easing: EASE_IN, fill: 'both' },
        );
      }
    } else {
      panel.style.transformOrigin = 'center';
      panel.animate(
        [
          { transform: 'scale(1)', opacity: 1 },
          { transform: 'scale(0.94)', opacity: 0 },
        ],
        { duration: 220, easing: EASE_IN, fill: 'both' },
      );
    }

    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      root.querySelectorAll('.promo-hero-clone').forEach((n) => n.remove());
      finishClose();
    }, CLOSE_MS + 30);
  }, [promo, finishClose]);

  // Escape cierra el detalle (salvo que esté abierto el prompt de login, que
  // maneja su propio Escape).
  useEffect(() => {
    if (!promo) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !loginPromptOpen) requestClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [promo, loginPromptOpen, requestClose]);

  // Limpieza al desmontar (navegación con ViewTransitions, etc.).
  useEffect(() => {
    // Avisa al script de /comercio/[id] que el drawer ya escucha eventos, para
    // poder abrir automáticamente una promo compartida (?promo=<id>).
    const w = window as unknown as { __promosDrawerReady?: boolean };
    w.__promosDrawerReady = true;
    window.dispatchEvent(new CustomEvent('promosapp:drawer-ready'));
    return () => {
      w.__promosDrawerReady = false;
      animsRef.current.forEach((a) => {
        try {
          a.cancel();
        } catch {
          /* ignore */
        }
      });
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      if (sharedTimerRef.current) window.clearTimeout(sharedTimerRef.current);
    };
  }, []);

  function onHeartClick(e: MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (!promo) return;
    if (!auth) {
      setLoginRedirect(`${window.location.pathname}${window.location.search}`);
      setLoginPromptOpen(true);
      return;
    }
    void toggleFavorite(promo);
  }

  async function handleShare() {
    if (!promo) return;
    // El link abre la Home con el detalle de esta promo ya abierto (?promo=<id>).
    const url = `${window.location.origin}/?promo=${encodeURIComponent(promo.id)}`;
    const data = {
      title: promo.title,
      text: `${promo.title} — ${promo.seller.business_name}`,
      url,
    };
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share(data);
        return;
      }
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setShared(true);
      if (sharedTimerRef.current) window.clearTimeout(sharedTimerRef.current);
      sharedTimerRef.current = window.setTimeout(() => {
        sharedTimerRef.current = null;
        setShared(false);
      }, 1800);
    } catch {
      /* sin permisos de portapapeles */
    }
  }

  if (!promo) return null;

  const hasDiscount =
    promo.original_price != null && promo.promo_price != null && promo.original_price > promo.promo_price;
  const offerLabel = promo.offer_label?.trim();
  const description = promo.description?.trim();
  const sellerLogo = promo.seller.logo_url;

  const diasSemana = estadoDiasSemana(promo.dias_validos);
  const fechasDias = fechasDiasValidos(promo.dias_validos);

  const sellerAddresses = sellerAddressLabels(promo.seller);
  const hasLocationLine = !promo.seller.online && (sellerAddresses.length > 0 || promo.distance_m != null);

  return (
    <div
      ref={rootRef}
      data-promo-drawer
      className="fixed inset-0 z-[2000]"
      role="dialog"
      aria-modal="true"
      aria-label={`Detalle de ${promo.title}`}
    >
      {/* Fondo oscurecido: click para cerrar */}
      <div
        ref={backdropRef}
        className="absolute inset-0 bg-ink/55 backdrop-blur-[2px]"
        onClick={requestClose}
        aria-hidden="true"
      />

      {/* Capa que centra la ficha en escritorio y la deja a pantalla completa
          en móvil. El panel de adentro es el que se anima. */}
      <div className="pointer-events-none absolute inset-0 z-10 flex items-stretch justify-center sm:items-center sm:p-5">
        <div
          ref={panelRef}
          data-promo-panel
          tabIndex={-1}
          className="pointer-events-auto flex h-full w-full flex-col overflow-hidden bg-[#F6F5F3] shadow-2xl outline-none sm:h-auto sm:max-h-[min(92dvh,54rem)] sm:w-[27rem] sm:rounded-[28px]"
        >
          {/* Barra superior con "Volver" */}
          <div
            className="promo-detail-fade promo-detail-d1 flex shrink-0 items-center justify-between gap-2 px-4 pb-3 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] sm:px-5 sm:pb-3 sm:pt-4"
            data-drawer-fade
          >
            <button
              type="button"
              onClick={requestClose}
              className="inline-flex items-center gap-1 rounded-full border border-sand-300 bg-white py-2 pl-2.5 pr-4 text-sm font-semibold text-ink shadow-[0_2px_8px_rgba(35,31,26,0.08)] transition-colors hover:border-ink/25 active:scale-95"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
              Volver
            </button>

            {/* Favorita + compartir, alineados con "Volver" arriba a la derecha */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onHeartClick}
                aria-pressed={fav}
                aria-label={fav ? 'Quitar de favoritas' : 'Agregar a favoritas'}
                className={`grid h-9 w-9 place-items-center rounded-full border border-sand-300 bg-white shadow-[0_2px_8px_rgba(35,31,26,0.08)] transition-colors hover:border-ink/25 active:scale-95 ${
                  fav ? 'text-brand' : 'text-ink'
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-[18px] w-[18px]"
                  fill={fav ? 'currentColor' : 'white'}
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
                onClick={handleShare}
                aria-label="Compartir promo"
                className="grid h-9 w-9 place-items-center rounded-full border border-sand-300 bg-white text-ink shadow-[0_2px_8px_rgba(35,31,26,0.08)] transition-colors hover:border-ink/25 active:scale-95"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-[18px] w-[18px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 3v12" />
                  <path d="m8 7 4-4 4 4" />
                  <path d="M4 13v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" />
                </svg>
              </button>
            </div>
          </div>

          {/* Contenido scrolleable: imagen arriba + hoja blanca abajo */}
          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] sm:px-5 sm:pb-5"
          >
            {/* Imagen principal */}
            <div
              ref={heroBoxRef}
              data-promo-hero
              className="relative aspect-[5/4] w-full overflow-hidden rounded-[22px] bg-sand-200 shadow-card sm:aspect-[16/10]"
            >
              {promo.image_url ? (
                <img
                  ref={heroImgRef}
                  src={promo.image_url}
                  alt={promo.title}
                  className="h-full w-full object-cover"
                  draggable={false}
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-sand-200 text-ink-soft/50">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-10 w-10"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <circle cx="9" cy="9" r="2" />
                    <path d="m21 15-5-5L5 21" />
                  </svg>
                  <span className="text-sm font-medium">Sin imagen</span>
                </div>
              )}

              {/* Sello de exclusiva, arriba a la izquierda */}
              {promo.exclusiva && (
                <span
                  title="Promo exclusiva"
                  className="promo-detail-fade promo-detail-d3 pointer-events-none absolute left-3 top-3 z-10 block h-8 w-auto sm:h-9"
                >
                  <img
                    src="/exclusiva.webp"
                    alt="Exclusiva"
                    className="h-full w-auto object-contain"
                    draggable={false}
                  />
                </span>
              )}

              {/* Oferta, abajo a la izquierda sobre la foto */}
              {offerLabel && (
                <span className="promo-detail-fade promo-detail-d3 absolute bottom-3 left-3 z-10 inline-block max-w-[calc(100%-1.5rem)] truncate rounded-full bg-brand px-3 py-1.5 text-xs font-extrabold uppercase italic leading-tight text-white shadow-sm sm:text-sm">
                  {offerLabel}
                </span>
              )}
            </div>

            {/* Hoja blanca con la información */}
            <div
              data-promo-sheet
              className="promo-detail-up promo-detail-d2 mt-4 rounded-[24px] bg-white p-5 shadow-[0_4px_24px_rgba(35,31,26,0.07)]"
              data-drawer-fade
            >
              {/* Comercio */}
              <a
                href={`/comercio/${promo.seller.id}`}
                className="group inline-flex max-w-full items-center gap-2"
              >
                {sellerLogo && (
                  <img
                    src={sellerLogo}
                    alt=""
                    className="h-6 w-6 shrink-0 rounded-md object-cover ring-1 ring-sand-300"
                    loading="lazy"
                    draggable={false}
                  />
                )}
                <span className="truncate text-sm font-bold tracking-wide text-brand">
                  {promo.seller.business_name}
                </span>
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 shrink-0 text-brand transition-transform group-hover:translate-x-0.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="m13 6 6 6-6 6" />
                </svg>
              </a>

              <h2 className="mt-2.5 font-display text-2xl font-bold leading-[1.15] text-ink sm:text-[28px]">
                {promo.title}
              </h2>

              {/* Precio */}
              {(promo.promo_price != null || hasDiscount) && (
                <div className="mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  {promo.promo_price != null && (
                    <span className="font-display text-3xl font-bold leading-none text-brand">
                      {fmt(promo.promo_price)}
                    </span>
                  )}
                  {hasDiscount && (
                    <span className="text-base font-medium text-ink-soft/60 line-through decoration-brand decoration-2">
                      {fmt(promo.original_price!)}
                    </span>
                  )}
                </div>
              )}

              {/* Ubicación / distancia / online */}
              {hasLocationLine && (
                <p className="mt-3 flex items-start gap-1.5 text-sm text-ink-soft">
                  <svg
                    viewBox="0 0 24 24"
                    className="mt-0.5 h-4 w-4 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  {sellerAddresses.length <= 1 ? (
                    <span>
                      {sellerAddresses[0] ?? promo.seller.city}
                      {promo.distance_m != null && (
                        <>
                          {(sellerAddresses[0] || promo.seller.city) && ' · '}
                          <span className="font-medium text-ink">{formatDistance(promo.distance_m)}</span>
                        </>
                      )}
                    </span>
                  ) : (
                    <span className="flex min-w-0 flex-col gap-0.5">
                      {sellerAddresses.map((address) => (
                        <span key={address}>{address}</span>
                      ))}
                      {promo.distance_m != null && (
                        <span className="mt-0.5 text-xs">
                          La más cercana: <span className="font-medium text-ink">{formatDistance(promo.distance_m)}</span>
                        </span>
                      )}
                    </span>
                  )}
                </p>
              )}
              {promo.seller.online === true && (
                <p className="mt-3 flex items-center gap-1.5 text-sm text-ink-soft">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="9" />
                    <path d="M3 12h18" />
                    <path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z" />
                  </svg>
                  Compra online
                </p>
              )}

              {/* Días válidos, en la barra rosada */}
              <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-brand-light/55 px-3.5 py-2.5 text-sm font-medium text-brand-dark">
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 shrink-0 text-brand"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                {diasSemana ? (
                  <span className="flex flex-wrap items-center gap-1">
                    Válida:
                    <span className="inline-flex items-center gap-1 align-middle">
                      {diasSemana.map((d) => (
                        <span
                          key={d.value}
                          title={d.nombre}
                          className={`inline-block w-3 text-center font-bold ${
                            d.valido ? 'text-brand' : 'text-ink-soft/30'
                          }`}
                        >
                          {d.letra}
                        </span>
                      ))}
                    </span>
                  </span>
                ) : fechasDias ? (
                  <span>
                    Válida el <span className="font-semibold text-brand">{fechasDias.join(', ')}</span>
                  </span>
                ) : (
                  <span>
                    Válida <span className="font-semibold text-brand">todos los días</span>
                  </span>
                )}
              </div>

              {/* Descripción */}
              {description && (
                <>
                  <h3 className="mt-5 font-display text-lg font-bold text-ink">Sobre la promo</h3>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-soft">
                    {description}
                  </p>
                </>
              )}

              {/* Acciones */}
              <div className="mt-5 flex flex-col gap-2">
                {!fromMap && promo.seller.online !== true && (
                  <a
                    href={`/mapa?seller=${promo.seller.id}`}
                    className="btn-secondary w-full border-brand text-brand hover:bg-brand/5"
                  >
                    Ver en mapa{promo.distance_m != null ? ` (${formatDistance(promo.distance_m)})` : ''}
                  </a>
                )}
                <a href={`/comercio/${promo.seller.id}`} className="btn-primary w-full">
                  Ver perfil del comercio
                </a>
              </div>
            </div>

            {/* Promos relacionadas: un solo bloque con ambos carruseles */}
            {(moreFromSeller.length > 0 || recommended.length > 0) && (
              <div className="promo-detail-fade mt-4 rounded-[24px] bg-white p-5 shadow-[0_4px_24px_rgba(35,31,26,0.07)]">
                {moreFromSeller.length > 0 && (
                  <section aria-labelledby="promo-more-seller">
                    <h3 id="promo-more-seller" className="font-display text-lg font-bold text-ink">
                      Más promos de {promo.seller.business_name}
                    </h3>
                    <div className="-mx-5 mt-3 flex snap-x gap-3 overflow-x-auto px-5 pb-2 pt-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {moreFromSeller.map((p) => (
                        <div key={p.id} className="w-32 shrink-0 snap-start sm:w-36">
                          <PromoCardReact promo={p} />
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {recommended.length > 0 && (
                  <section
                    aria-labelledby="promo-recommended"
                    className={moreFromSeller.length > 0 ? 'mt-5' : ''}
                  >
                    <h3 id="promo-recommended" className="font-display text-lg font-bold text-ink">
                      También podría interesarte
                    </h3>
                    <div className="-mx-5 mt-3 flex snap-x gap-3 overflow-x-auto px-5 pb-2 pt-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {recommended.map((p) => (
                        <div key={p.id} className="w-32 shrink-0 snap-start sm:w-36">
                          <PromoCardReact promo={p} />
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {shared && (
        <div className="pointer-events-none absolute bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-xs font-medium text-white shadow-lg">
          Link copiado
        </div>
      )}

      <LoginPromptModal
        open={loginPromptOpen}
        onClose={() => setLoginPromptOpen(false)}
        redirectTo={loginRedirect}
      />
    </div>
  );
}
