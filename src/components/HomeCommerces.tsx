import { useEffect, useState } from 'react';
import { extraLocationsLabel } from '../lib/commerceAddresses';

interface CommerceCard {
  id: string;
  nombre: string;
  logo_url: string;
  banner_url: string;
  distance_m: number | null;
  ubicaciones: number;
}

const formatDistance = (m: number) => {
  const rounded = Math.round(m);
  if (rounded < 1000) return `${rounded} m`;
  return `${(rounded / 1000).toFixed(rounded < 10000 ? 1 : 0).replace('.', ',')} km`;
};

function readCity(): string | null {
  const cookieMatch = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
  if (cookieMatch) {
    try {
      return decodeURIComponent(cookieMatch[1]);
    } catch {
      return cookieMatch[1];
    }
  }
  try {
    return localStorage.getItem('promosapp_city');
  } catch {
    return null;
  }
}

function readCoords(): { lat: number; lon: number } | null {
  try {
    const raw = localStorage.getItem('promosapp_coords');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.lat === 'number' && typeof parsed?.lon === 'number') return parsed;
  } catch {
    /* ignore */
  }
  return null;
}

export default function HomeCommerces() {
  const [city, setCity] = useState<string | null>(null);
  const [commerces, setCommerces] = useState<CommerceCard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setCity(readCity());
    const onCityChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ city?: string }>).detail;
      if (detail?.city) setCity(detail.city);
    };
    window.addEventListener('promosapp:city-changed', onCityChanged);
    return () => window.removeEventListener('promosapp:city-changed', onCityChanged);
  }, []);

  useEffect(() => {
    if (!city) return;
    let cancelled = false;
    const params = new URLSearchParams({ ciudad: city });
    const coords = readCoords();
    if (coords) {
      params.set('lat', String(coords.lat));
      params.set('lon', String(coords.lon));
    }

    setLoading(true);
    fetch(`/api/comercios?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: CommerceCard[]) => {
        if (!cancelled) setCommerces(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setCommerces([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [city]);

  if (!city) return null;
  if (!loading && commerces.length === 0) return null;

  return (
    <section className="py-5" aria-labelledby="home-commerces-title">
      <div className="mx-auto max-w-6xl px-4">
        <h2 id="home-commerces-title" className="mb-3 text-lg font-bold uppercase tracking-wide">
          COMERCIOS
        </h2>
      </div>

      {loading ? (
        <div className="carousel-track flex gap-3 overflow-hidden">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="w-64 shrink-0 animate-pulse rounded-2xl bg-white p-1.5 shadow-card sm:w-80"
            >
              <div className="aspect-[2.2/1] rounded-[14px] bg-sand-200" />
              <div className="flex items-center gap-3 p-2 pt-3">
                <div className="h-12 w-12 rounded-xl bg-sand-200 sm:h-14 sm:w-14" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-sand-200" />
                  <div className="h-3 w-1/2 rounded bg-sand-200" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="carousel-track flex snap-x gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {commerces.map((commerce) => {
            const distanceLabel =
              commerce.distance_m != null ? `A ${formatDistance(commerce.distance_m)}` : city;
            const extraLocations = extraLocationsLabel(commerce.ubicaciones ?? 1);
            return (
              <a
                key={commerce.id}
                href={`/comercio/${commerce.id}`}
                className="group w-64 shrink-0 snap-start rounded-2xl bg-white p-1.5 text-left shadow-[0_4px_16px_-6px_rgba(35,31,26,0.16),0_1px_3px_rgba(35,31,26,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_26px_-8px_rgba(35,31,26,0.24)] sm:w-80"
              >
                <div className="relative aspect-[2.2/1] w-full overflow-hidden rounded-[14px] bg-sand-200">
                  <img
                    src={commerce.banner_url}
                    alt=""
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    loading="lazy"
                    draggable={false}
                  />
                </div>

                <div className="flex items-center gap-3 p-2 pb-2.5 pt-3 sm:gap-3.5 sm:px-2.5 sm:pb-3">
                  <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-sand-200 bg-white shadow-[0_1px_4px_rgba(35,31,26,0.1)] sm:h-14 sm:w-14 sm:rounded-2xl">
                    <img
                      src={commerce.logo_url}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                      draggable={false}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-base font-bold leading-tight text-ink sm:text-lg">
                      {commerce.nombre}
                    </span>
                    <span className="mt-1 flex items-center gap-1 text-xs font-medium text-ink-soft sm:text-[13px]">
                      <svg
                        viewBox="0 0 24 24"
                        className="h-3.5 w-3.5 shrink-0 text-ink-soft sm:h-4 sm:w-4"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
                      </svg>
                      <span className="min-w-0 truncate">{distanceLabel}</span>
                      {extraLocations && (
                        <span className="shrink-0 text-[11px] font-medium text-ink-soft">
                          · {extraLocations}
                        </span>
                      )}
                    </span>
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      )}
    </section>
  );
}
