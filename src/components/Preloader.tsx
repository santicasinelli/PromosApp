import { useEffect, useState } from 'react';

// Tiempo mínimo que el preloader queda visible, contado desde el inicio de la
// navegación (no desde la hidratación), para que no parpadee en cargas rápidas.
const MIN_VISIBLE_MS = 1000;

// El Layout envuelve el contenido de la página en un contenedor `relative`
// que arranca debajo del header y termina antes del footer; el preloader lo
// cubre con `absolute inset-x-0 top-0`. Así jamás superpone el header ni el
// footer y, al renderizarse en el servidor, tapa el contenido desde el
// primer paint (sin dejar ver la pantalla anterior un instante antes).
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

  // `100dvh`: cubre siempre toda la franja del viewport que queda debajo del
  // header (aunque el contenido inicial sea corto, como en el home), así el
  // footer no queda a la vista ni se ve saltar cuando el contenido crece.
  return (
    <div
      aria-hidden={hidden}
      className={`absolute inset-x-0 top-0 z-40 flex h-[100dvh] items-center justify-center bg-white transition-opacity duration-500 ease-out ${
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
          className="relative z-10 h-32 w-32 object-contain"
        />
        <span className="absolute inset-0 -m-4 rounded-full border-[3px] border-brand/40 motion-safe:animate-ping">
          <span className="sr-only">Cargando</span>
        </span>
      </div>
    </div>
  );
}