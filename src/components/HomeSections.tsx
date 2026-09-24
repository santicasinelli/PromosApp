import { useEffect, useState } from 'react';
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
  return (
    <section className="mx-auto max-w-6xl px-4 py-5">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {promos.length > 0 ? (
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {promos.map((p) => (
            <div key={p.id} className="w-[42vw] shrink-0 snap-start sm:w-64">
              <PromoCardReact promo={p} />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-ink-soft">{emptyMessage}</p>
      )}
    </section>
  );
}

function SkeletonRow() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-5">
      <div className="mb-3 h-5 w-40 animate-pulse rounded bg-sand-300" />
      <div className="flex gap-3 overflow-hidden">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-48 w-[42vw] shrink-0 animate-pulse rounded-card bg-sand-200 sm:h-52 sm:w-64" />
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
