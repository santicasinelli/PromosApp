import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  label?: string;
  className?: string;
}

const TIP_WIDTH = 224;
const MARGIN = 8;

/**
 * Icono de información que despliega una pequeña vista explicativa.
 * Se abre al pasar el mouse, con el foco (teclado) o al hacer click (queda
 * fijado hasta volver a clickear o hacer click afuera). Se cierra con Escape.
 * El popover se posiciona con `fixed` y se limita al viewport para no salirse
 * de pantalla dentro de las tarjetas del checkout.
 */
export default function InfoTip({ children, label = 'Más información', className = '' }: Props) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  const popRef = useRef<HTMLSpanElement>(null);
  const id = useId();
  const open = hover || pinned;

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const place = () => {
      const btn = ref.current;
      const pop = popRef.current;
      if (!btn || !pop) return;
      const r = btn.getBoundingClientRect();
      const width = Math.min(TIP_WIDTH, window.innerWidth - MARGIN * 2);
      let left = r.left + r.width / 2 - width / 2;
      left = Math.max(MARGIN, Math.min(left, window.innerWidth - width - MARGIN));
      const h = pop.offsetHeight;
      let top = r.bottom + 8;
      if (top + h > window.innerHeight - MARGIN) top = Math.max(MARGIN, r.top - h - 8);
      setPos({ left, top, width });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinned(false);
        setHover(false);
      }
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setPinned(false);
        setHover(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  return (
    <span
      ref={ref}
      className={`relative inline-flex shrink-0 ${className}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setPinned((v) => !v);
        }}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        className="inline-flex items-center justify-center rounded-full text-ink-soft transition-colors hover:text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-3.5 w-3.5" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11.5v4.5" strokeLinecap="round" />
          <circle cx="12" cy="8" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      </button>

      {open && (
        <span
          ref={popRef}
          role="tooltip"
          id={id}
          style={{
            position: 'fixed',
            left: pos?.left ?? -9999,
            top: pos?.top ?? -9999,
            width: pos?.width ?? TIP_WIDTH,
            visibility: pos ? 'visible' : 'hidden',
          }}
          className="pointer-events-none z-50 rounded-card border border-sand-300 bg-white p-3 text-left text-xs font-normal leading-relaxed text-ink-soft shadow-card"
        >
          {children}
        </span>
      )}
    </span>
  );
}
