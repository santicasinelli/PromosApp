import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';

const banners = [
  {
    id: 'burger',
    image: '/banners/hero.webp',
    background: 'linear-gradient(135deg, #ffd04a 0%, #fac242 52%, #f6b52e 100%)',
    imageClass: 'object-[55%_center]',
    label: 'PROMO DE LA SEMANA',
    title: ['Mucho sabor.', 'Menos gasto.'],
    description: 'Disfrutá un 30% OFF en tus burgers favoritas de Brava Burger.',
  },
  {
    id: 'cafe',
    image: '/banners/cafe.webp',
    background: 'linear-gradient(135deg, #fbe7c7 0%, #f5d5a6 52%, #edc18a 100%)',
    imageClass: 'object-[25%_center]',
    label: 'PAUSA CON DESCUENTO',
    title: ['El café sabe', 'mejor de a dos.'],
    description: 'Disfrutá un 2x1 en café y medialunas en Casa Miga.',
  },
  {
    id: 'sneakers',
    image: '/banners/sneakers.webp',
    background: 'linear-gradient(135deg, #eef1e5 0%, #dbdfcd 52%, #c4cdb6 100%)',
    imageClass: 'object-[40%_center]',
    label: 'ESTILO QUE CONVIENE',
    title: ['Estrená más.', 'Gastá menos.'],
    description: 'Encontrá un 25% OFF en zapatillas de Distrito Urbano.',
  },
] as const;

type PromoId = (typeof banners)[number]['id'];

interface Props {
  links?: Partial<Record<PromoId, string>>;
}

export default function PromoBanners({ links }: Props) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [failedImages, setFailedImages] = useState<PromoId[]>([]);
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const swipedRef = useRef(false);
  const banner = banners[active];

  // Sin flechas visibles, las promociones rotan solas. Se pausa al pasar el
  // mouse, al enfocar un link o mientras se desliza, y respeta
  // prefers-reduced-motion.
  useEffect(() => {
    if (paused || dragging) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setActive((index) => (index + 1) % banners.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [paused, dragging]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as Element;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // Si el navegador no permite capturar el puntero, seguimos igual.
    }
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    swipedRef.current = false;
    setDragging(true);
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);

    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    // Solo cambia de banner con un gesto claramente horizontal.
    if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) return;

    swipedRef.current = true;
    setActive(
      (index) => (index + (dx < 0 ? 1 : -1) + banners.length) % banners.length,
    );
  };

  const handlePointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.id !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  const handleLostPointerCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.id !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  // Evita que el enlace se abra al terminar un deslizamiento sobre él.
  const handleClickCapture = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!swipedRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    swipedRef.current = false;
  };

  return (
    <section
      aria-label="Promociones recomendadas"
      className="mx-auto w-full max-w-4xl px-4 py-2"
    >
      <div
        className={`relative isolate flex min-h-[210px] touch-pan-y items-center overflow-hidden rounded-[22px] px-4 py-4 sm:min-h-[360px] sm:rounded-[26px] sm:px-9 sm:py-7 ${dragging ? 'select-none' : ''}`}
        style={{ background: banner.background }}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={() => setPaused(false)}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handleLostPointerCapture}
        onClickCapture={handleClickCapture}
      >
        {!failedImages.includes(banner.id) && (
          <img
            key={banner.id}
            src={banner.image}
            alt=""
            draggable={false}
            onError={() =>
              setFailedImages((ids) =>
                ids.includes(banner.id) ? ids : [...ids, banner.id],
              )
            }
            className={`pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-1/2 select-none object-cover [-webkit-mask-image:linear-gradient(to_right,transparent,black_22%)] [mask-image:linear-gradient(to_right,transparent,black_22%)] sm:w-[50%] sm:[-webkit-mask-image:linear-gradient(to_right,transparent,black_18%)] sm:[mask-image:linear-gradient(to_right,transparent,black_18%)] ${banner.imageClass}`}
          />
        )}

        <div className="relative z-10 max-w-[56%] text-[#302019] sm:max-w-[370px]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff2c9] px-2.5 py-1 text-[9px] font-bold tracking-wide sm:gap-2 sm:px-3 sm:py-1.5 sm:text-sm">
            <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0 sm:h-4 sm:w-4" fill="currentColor" aria-hidden="true">
              <path d="M13 2 4.5 13.5h6L9.5 22 19 10h-6.2L13 2Z" />
            </svg>
            {banner.label}
          </span>

          <h2 className="mt-2 whitespace-normal font-display text-[clamp(1.35rem,6.2vw,2.2rem)] font-extrabold leading-none tracking-[-0.055em] sm:mt-3 sm:whitespace-nowrap sm:text-[clamp(2.2rem,4.25vw,3.9rem)] sm:tracking-[-0.065em]">
            {banner.title[0]}
            <br />
            {banner.title[1]}
          </h2>

          <p className="mt-2 text-[11.5px] leading-snug sm:mt-3 sm:max-w-[265px] sm:text-[15px] sm:leading-relaxed">
            {banner.description}
          </p>

          <a
            href={links?.[banner.id] ?? '/buscar'}
            className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-full bg-[#302019] px-4 text-xs font-bold text-white transition-colors hover:bg-[#533426] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#302019] sm:mt-4 sm:min-h-11 sm:gap-3 sm:px-5 sm:text-sm"
          >
            Ver promoción <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>
    </section>
  );
}
