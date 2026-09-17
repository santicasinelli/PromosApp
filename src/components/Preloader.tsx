import { useEffect, useState } from 'react';

// Tiempo mínimo que el preloader queda visible, contado desde el inicio de la
// navegación (no desde la hidratación), para que no parpadee en cargas rápidas.
const MIN_VISIBLE_MS = 1000;

export default function Preloader() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let done = false;
    let hideTimer: number | undefined;

    const finish = () => {
      if (done) return;
      done = true;
      setHidden(true);
    };

    // `performance.now()` mide desde el inicio de la navegación, así que
    // respetamos el mínimo aunque el evento `load` ya haya pasado.
    const scheduleHide = () => {
      const remaining = Math.max(0, MIN_VISIBLE_MS - performance.now());
      hideTimer = window.setTimeout(finish, remaining);
    };

    if (document.readyState === 'complete') {
      scheduleHide();
    } else {
      window.addEventListener('load', scheduleHide);
    }

    // Respaldo: por si `load` tarda demasiado (o nunca dispara), el preloader
    // nunca debe quedarse tapando la página en un estado roto.
    const fallback = window.setTimeout(finish, 3500);

    return () => {
      window.removeEventListener('load', scheduleHide);
      window.clearTimeout(fallback);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, []);

  return (
    <div
      aria-hidden={hidden}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-white transition-opacity duration-500 ease-out ${
        hidden ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div
        className={`relative transition-transform duration-500 ease-out ${
          hidden ? 'scale-90' : 'scale-100'
        }`}
      >
        <img
          src="/logoIcono.webp"
          alt="PromosApp"
          className="relative z-10 h-20 w-20 object-contain"
        />
        <span className="absolute inset-0 -m-2.5 rounded-full border-[3px] border-brand/40 motion-safe:animate-ping">
          <span className="sr-only">Cargando</span>
        </span>
      </div>
    </div>
  );
}