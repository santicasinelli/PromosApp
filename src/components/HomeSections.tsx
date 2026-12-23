import { useEffect, useState } from 'react';
import PromoCardReact from './PromoCardReact';
import type { PromoCardData } from '../lib/promos';

import Hero from './Hero';
import Icon from './Icon';
import { discount } from '../lib/promoDisplay';

interface Sections {
  exclusive: PromoCardData[];
  featured: PromoCardData[];
  nearby: PromoCardData[];
  all: PromoCardData[];
}

const EMPTY: Sections = { exclusive: [], featured: [], nearby: [], all: [] };

function Heading({
  title,
  icon,
  url,
  label = 'Ver todo',
}: {
  title: string;
  icon: string;
  url: string;
  label?: string;
}) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2.5 text-[22px] font-extrabold tracking-tight sm:text-[26px]">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-blush text-action">
          <Icon name={icon} size={20} />
        </span>
        {title}
      </h2>
      <a
        href={url}
        className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-2 font-bold text-action hover:bg-blush"
      >
        {label}
        <Icon name="arrow" size={17} />
      </a>
    </div>
  );
}

function Cards({ items }: { items: PromoCardData[] }) {
  return (
    <div className="grid auto-cols-[66%] grid-flow-col gap-3 overflow-x-auto pb-2 snap-x [&>article]:snap-start sm:grid-flow-row sm:grid-cols-2 lg:grid-cols-4">
      {items.map((p) => (
        <PromoCardReact key={p.id} promo={p} />
      ))}
    </div>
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

  const { all, nearby, featured, exclusive } = sections;
  const max = Math.max(0, ...[...all, ...featured].map(discount));
  return (
    <div className="space-y-6 sm:space-y-7">
      <Hero max={max} />
      <section>
        <Heading title="Destacadas" icon="spark" url="/buscar" />
        {loading ? (
          <div className="h-56 animate-pulse rounded-card bg-sand-200" />
        ) : featured.length || all.length ? (
          <Cards items={(featured.length ? featured : all).slice(0, 4)} />
        ) : (
          <div className="empty-box">
            <img src="/promos/mascot.webp" alt="" className="h-28" />
            <h2>Todavía no hay promos</h2>
            <p>No encontramos ofertas activas en {city}.</p>
            <button
              className="btn-secondary"
              onClick={() => window.dispatchEvent(new Event('promosapp:open-city-modal'))}
            >
              Cambiar ciudad
            </button>
          </div>
        )}
      </section>
      <section>
        <Heading title="Cerca de vos" icon="pin" url="/mapa" label="Ver mapa" />
        {nearby.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {nearby.slice(0, 2).map((p) => (
              <PromoCardReact horizontal key={p.id} promo={p} />
            ))}
          </div>
        ) : (
          <button
            className="btn-secondary"
            onClick={() => window.dispatchEvent(new Event('promosapp:open-city-modal'))}
          >
            Elegir ubicación
          </button>
        )}
      </section>
      <nav className="flex flex-wrap gap-3" aria-label="Ahorro">
        <a href="/bancos" className="btn-secondary">
          Bancos y billeteras
        </a>
        <a href="/pro" className="btn-secondary">
          Promos Pro
        </a>
        <a href="/ahorro" className="btn-secondary">
          Mi ahorro
        </a>
      </nav>
      {exclusive.length > 0 && (
        <section>
          <Heading title="Exclusivas" icon="ticket" url="/buscar?filtro=exclusivas" />
          <Cards items={exclusive.slice(0, 4)} />
        </section>
      )}
      {all.length > 4 && (
        <section>
          <Heading title={'Todas las promos en ' + city} icon="tag" url="/buscar" />
          <Cards items={all} />
        </section>
      )}
    </div>
  );
}
