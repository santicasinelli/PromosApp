import { useEffect, useRef, useState } from 'react';
import PromoCardReact from './PromoCardReact';
import type { PromoCardData } from '../lib/promos';

interface Sections {
  exclusive: PromoCardData[];
  featured: PromoCardData[];
  nearby: PromoCardData[];
  all: PromoCardData[];
}

const EMPTY: Sections = { exclusive: [], featured: [], nearby: [], all: [] };

function Row({
  title,
  promos,
  emptyMessage,
}: {
  title: string;
  promos: PromoCardData[];
  emptyMessage: string;
}) {
  // Cantidad de promos que sobra de la primera fila (no entran a la vista) y
  // por eso van a una segunda fila. Se re-mide al hidratar y al cambiar el
  // tamaño porque depende del ancho: si la primera fila tiene lugar, la
  // segunda no se muestra.
  const trackRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(0);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || promos.length === 0) return;
    let raf = 0;
    const compute = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const card = el.querySelector<HTMLElement>('[data-card-width]');
        if (!card) return;
        const gap = 12; // gap-3 entre cards
        const capacity = Math.max(1, Math.floor((el.clientWidth + gap) / (card.offsetWidth + gap)));
        const next = Math.max(0, promos.length - capacity);
        setOverflow((prev) => (prev === next ? prev : next));
      });
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [promos.length]);

  const firstCount = promos.length - overflow;
  const first = promos.slice(0, firstCount);
  const rest = promos.slice(firstCount);

  return (
    <section className="py-5">
      <div className="mx-auto max-w-6xl px-4">
        <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      </div>
      {promos.length > 0 ? (
        <div className="flex flex-col gap-3">
          <div
            ref={trackRef}
            className="carousel-track flex snap-x gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {first.map((p) => (
              <div key={p.id} data-card-width className="w-40 shrink-0 snap-start sm:w-56">
                <PromoCardReact promo={p} />
              </div>
            ))}
          </div>
          {rest.length > 0 && (
            <div className="carousel-track carousel-track-indent flex snap-x gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {rest.map((p) => (
                <div key={p.id} className="w-40 shrink-0 snap-start sm:w-56">
                  <PromoCardReact promo={p} />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mx-auto max-w-6xl px-4">
          <p className="text-sm text-ink-soft">{emptyMessage}</p>
        </div>
      )}
    </section>
  );
}

function SkeletonRow() {
  return (
    <section className="py-5">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-3 h-5 w-40 animate-pulse rounded bg-sand-300" />
      </div>
      <div className="flex flex-col gap-3">
        {[0, 1].map((r) => (
          <div key={r} className={`carousel-track flex gap-3 overflow-hidden ${r === 1 ? 'carousel-track-indent' : ''}`}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-56 w-40 shrink-0 animate-pulse rounded-card bg-sand-200 sm:h-72 sm:w-56" />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export default function HomeSections() {
  const [city, setCity] = useState<string | null>(null);
  const [sections, setSections] = useState<Sections>(EMPTY);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const cookieMatch = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
    const resolvedCity = cookieMatch
      ? decodeURIComponent(cookieMatch[1])
      : localStorage.getItem('promosapp_city');
    setCity(resolvedCity);
  }, []);

  useEffect(() => {
    if (!city) return;

    let coords: { lat: number; lon: number } | null = null;
    try {
      const raw = localStorage.getItem('promosapp_coords');
      if (raw) coords = JSON.parse(raw);
    } catch {
      /* ignore */
    }

    const params = new URLSearchParams({ ciudad: city });
    if (coords) {
      params.set('lat', String(coords.lat));
      params.set('lon', String(coords.lon));
    }

    setLoading(true);
    fetch(`/api/promos?${params.toString()}`)
      .then((r) => r.json())
      .then((data: Sections) => setSections(data))
      .catch(() => setSections(EMPTY))
      .finally(() => setLoading(false));
  }, [city]);

  if (!city) {
    return (
      <div className="grid min-h-[40vh] place-items-center px-4 text-center text-ink-soft">
        Elegí tu ciudad para ver las promociones disponibles.
      </div>
    );
  }

  if (loading) {
    return (
      <>
        <SkeletonRow />
        <SkeletonRow />
      </>
    );
  }

  return (
    <>
      <Row
        title="Promos exclusivas de la app"
        promos={sections.exclusive}
        emptyMessage="Todavía no hay promos exclusivas en tu ciudad."
      />
      <Row
        title="Destacadas del día"
        promos={sections.featured}
        emptyMessage="Sin destacadas por ahora."
      />
      <Row
        title="Más cercanas a ti"
        promos={sections.nearby}
        emptyMessage="Activá tu ubicación para ver promos cerca tuyo."
      />
      <Row
        title={`Todas las promos en ${city}`}
        promos={sections.all}
        emptyMessage="Todavía no hay promociones activas en tu ciudad."
      />
    </>
  );
}
