import { useCallback, useEffect, useRef, useState } from 'react';

interface Props {
  file: File;
  /** Relación ancho/alto del recorte. La portada de la promo usa 3/4. */
  aspect: number;
  onCancel: () => void;
  onConfirm: (blob: Blob) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const OUTPUT_WIDTH = 900;

interface Size {
  w: number;
  h: number;
}

function clamp(v: number, min: number, max: number) {
  return Math.min(Math.max(v, min), max);
}

/**
 * Vista para recortar la foto de la promo a una relación fija (por defecto
 * 3:4, la misma que la portada de la tarjeta y el fondo del drawer). Se puede
 * arrastrar para mover y usar el control para acercar/alejar. Al confirmar
 * devuelve un Blob ya recortado para subir.
 */
export default function ImageCropper({ file, aspect, onCancel, onConfirm }: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const imgElRef = useRef<HTMLImageElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const initializedRef = useRef(false);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  const [natural, setNatural] = useState<Size | null>(null);
  const [frame, setFrame] = useState<Size | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [encoding, setEncoding] = useState(false);

  // Cargar la imagen elegida.
  useEffect(() => {
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    const img = new Image();
    img.onload = () => {
      imgElRef.current = img;
      setNatural({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.src = url;
    return () => {
      URL.revokeObjectURL(url);
      objectUrlRef.current = null;
      imgElRef.current = null;
      initializedRef.current = false;
    };
  }, [file]);

  // Medir el marco (cambia con el tamaño de la pantalla).
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => setFrame({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const baseScale =
    natural && frame ? Math.max(frame.w / natural.w, frame.h / natural.h) : 1;
  const totalScale = baseScale * zoom;
  const dispW = natural ? natural.w * totalScale : 0;
  const dispH = natural ? natural.h * totalScale : 0;

  const clampOffset = useCallback(
    (o: { x: number; y: number }, dw: number, dh: number, fr: Size) => ({
      x: clamp(o.x, fr.w - dw, 0),
      y: clamp(o.y, fr.h - dh, 0),
    }),
    [],
  );

  // Centrar la imagen cuando ya conocemos su tamaño y el del marco.
  useEffect(() => {
    if (!natural || !frame || initializedRef.current) return;
    const dw = natural.w * baseScale;
    const dh = natural.h * baseScale;
    setOffset({ x: (frame.w - dw) / 2, y: (frame.h - dh) / 2 });
    initializedRef.current = true;
  }, [natural, frame, baseScale]);

  // Si cambia el tamaño del marco (o el zoom) mantener la imagen cubriéndolo.
  useEffect(() => {
    if (!natural || !frame || !initializedRef.current) return;
    setOffset((o) => clampOffset(o, dispW, dispH, frame));
  }, [natural, frame, dispW, dispH, clampOffset]);

  const applyZoom = useCallback(
    (nextZoom: number) => {
      if (!natural || !frame) return;
      const z = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
      const s0 = baseScale * zoom;
      const s1 = baseScale * z;
      // Punto de la imagen que está en el centro del marco.
      const px = (frame.w / 2 - offset.x) / s0;
      const py = (frame.h / 2 - offset.y) / s0;
      const dw1 = natural.w * s1;
      const dh1 = natural.h * s1;
      const raw = { x: frame.w / 2 - px * s1, y: frame.h / 2 - py * s1 };
      setZoom(z);
      setOffset(clampOffset(raw, dw1, dh1, frame));
    },
    [natural, frame, baseScale, zoom, offset, clampOffset],
  );

  // Arrastrar para mover la imagen.
  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current || !frame) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current = { x: e.clientX, y: e.clientY };
    setOffset((o) => clampOffset({ x: o.x + dx, y: o.y + dy }, dispW, dispH, frame));
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  // React registra onWheel como pasivo, así que preventDefault() no frena el
  // scroll de atrás; se engancha el listener nativo sin pasividad.
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      applyZoom(zoom - e.deltaY * 0.0015);
    };
    el.addEventListener('wheel', handler, { passive: false });
    return () => el.removeEventListener('wheel', handler);
  }, [applyZoom, zoom]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  function handleConfirm() {
    const img = imgElRef.current;
    if (!img || !natural || !frame) return;
    setEncoding(true);

    const outW = OUTPUT_WIDTH;
    const outH = Math.round(OUTPUT_WIDTH / aspect);
    const sourceX = -offset.x / totalScale;
    const sourceY = -offset.y / totalScale;
    const sourceW = frame.w / totalScale;
    const sourceH = frame.h / totalScale;

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setEncoding(false);
      return;
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sourceX, sourceY, sourceW, sourceH, 0, 0, outW, outH);

    canvas.toBlob(
      (blob) => {
        setEncoding(false);
        if (blob) onConfirm(blob);
      },
      'image/webp',
      0.9,
    );
  }

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-ink/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Recortar imagen"
    >
      <div className="card w-full max-w-sm p-5">
        <h2 className="text-center text-lg font-semibold">Recortá tu imagen</h2>
        <p className="mt-1 text-center text-xs text-ink-soft">
          Ajustá el encuadre para la portada de la promo. Arrastrá para mover y
          usá el control para acercar.
        </p>

        <div
          ref={frameRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          style={{ aspectRatio: `${aspect}` }}
          className="relative mt-4 w-full cursor-grab touch-none overflow-hidden rounded-card bg-ink/20 active:cursor-grabbing"
        >
          {natural && frame ? (
            <img
              src={objectUrlRef.current ?? undefined}
              alt=""
              draggable={false}
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: dispW,
                height: dispH,
                transform: `translate(${offset.x}px, ${offset.y}px)`,
                maxWidth: 'none',
                userSelect: 'none',
              }}
            />
          ) : (
            <div className="grid h-full w-full place-items-center text-sm text-ink-soft">
              Cargando…
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center gap-3">
          <svg className="h-4 w-4 shrink-0 text-ink-soft" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <circle cx="11" cy="11" r="7" strokeWidth={2} />
          </svg>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => applyZoom(Number(e.target.value))}
            className="w-full accent-brand"
            aria-label="Zoom"
          />
          <svg className="h-5 w-5 shrink-0 text-ink-soft" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <circle cx="11" cy="11" r="7" strokeWidth={2} />
            <path d="M11 8v6M8 11h6" strokeWidth={2} strokeLinecap="round" />
          </svg>
        </div>

        <div className="mt-5 flex items-center gap-2">
          <button type="button" onClick={onCancel} className="btn-secondary flex-1" disabled={encoding}>
            Cancelar
          </button>
          <button type="button" onClick={handleConfirm} className="btn-primary flex-1" disabled={encoding || !natural}>
            {encoding ? 'Procesando…' : 'Usar imagen'}
          </button>
        </div>
      </div>
    </div>
  );
}
