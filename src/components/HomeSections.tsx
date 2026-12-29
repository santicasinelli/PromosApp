import { useEffect, useMemo, useState } from 'react';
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
  perRow = 10,
  maxItems,
  hideWhenEmpty = false,
}: {
  title: string;
  promos: PromoCardData[];
  emptyMessage: string;
  /** Promos por fila. Si sobran, siguen en otra fila debajo. */
  perRow?: number;
  /** Tope de promos a mostrar (ej. Destacadas del día: 10). */
  maxItems?: number;
  /** Si no hay promos, no renderiza la sección (ni el mensaje vacío). */
  hideWhenEmpty?: boolean;
}) {
  const items = maxItems ? promos.slice(0, maxItems) : promos;
  if (hideWhenEmpty && items.length === 0) return null;
  const rows: PromoCardData[][] = [];
  for (let i = 0; i < items.length; i += perRow) {
    rows.push(items.slice(i, i + perRow));
  }

  return (
    <section className="py-5">
      <div className="mx-auto max-w-6xl px-4">
        <h2 className="mb-3 text-lg font-bold uppercase tracking-wide">{title}</h2>
      </div>
      {items.length > 0 ? (
        <div className="flex flex-col gap-3">
          {rows.map((row, ri) => (
            <div
              key={ri}
              className="carousel-track flex snap-x gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {row.map((p) => (
                <div key={p.id} className="w-40 shrink-0 snap-start sm:w-56">
                  <PromoCardReact promo={p} elevated />
                </div>
              ))}
            </div>
          ))}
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
          <div key={r} className="carousel-track flex gap-3 overflow-hidden">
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

  // Link compartido de una promo (/?promo=<id>): abre su detalle sobre la Home.
  // Se pide la promo por API para que funcione aunque el visitante no tenga
  // ciudad elegida o esté viendo otra ciudad.
  useEffect(() => {
    const promoId = new URLSearchParams(window.location.search).get('promo');
    if (!promoId) return;

    let cancelled = false;
    let dispatched = false;

    const openWhenReady = (promo: PromoCardData) => {
      if (cancelled || dispatched) return;
      const dispatch = () => {
        if (cancelled || dispatched) return;
        dispatched = true;
        window.dispatchEvent(
          new CustomEvent('promosapp:open-promo', {
            detail: { ...promo, origin: null },
          }),
        );
      };
      const w = window as unknown as { __promosDrawerReady?: boolean };
      if (w.__promosDrawerReady) dispatch();
      else window.addEventListener('promosapp:drawer-ready', dispatch, { once: true });
    };

    fetch(`/api/promo/${encodeURIComponent(promoId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((promo: PromoCardData | null) => {
        if (promo?.id) openWhenReady(promo);
      })
      .catch(() => {
        /* promo inexistente o error de red: la Home queda normal */
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // "Para vos": selección aleatoria de promos de la ciudad, sin repetir.
  // Se arma con las promos que ya trajo la Home y se mezcla en cada carga.
  const paraVos = useMemo(() => {
    const seen = new Set<string>();
    const pool = [
      ...sections.all,
      ...sections.nearby,
      ...sections.featured,
      ...sections.exclusive,
    ].filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 10);
  }, [sections]);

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
        title="EXCLUSIVAS"
        promos={sections.exclusive}
        emptyMessage="Todavía no hay promos exclusivas en tu ciudad."
        hideWhenEmpty
      />
      <Row
        title="DESTACADAS"
        promos={sections.featured}
        emptyMessage="Sin destacadas por ahora."
        perRow={5}
        maxItems={10}
      />
      <Row
        title="CERCA TUYO"
        promos={sections.nearby}
        emptyMessage="Activá tu ubicación para ver promos cerca tuyo."
      />
      <Row
        title="PARA VOS"
        promos={paraVos}
        emptyMessage="Todavía no hay promos para vos."
        hideWhenEmpty
      />
      <Row
        title="TODAS LAS PROMOS"
        promos={sections.all}
        emptyMessage="Todavía no hay promociones activas en tu ciudad."
      />
    </>
  );
}
