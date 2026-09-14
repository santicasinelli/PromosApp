import { useEffect, useState } from 'react';
import PromoCardReact from './PromoCardReact';
import type { PromoCardData } from '../lib/promos';

export default function SearchResults() {
  const [city, setCity] = useState<string | null>(null);
  const [results, setResults] = useState<PromoCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useState<{ q: string | null; categoria: string | null }>({
    q: null,
    categoria: null,
  });

  useEffect(() => {
    const url = new URL(window.location.href);
    setParams({ q: url.searchParams.get('q'), categoria: url.searchParams.get('categoria') });

    const cookieMatch = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
    setCity(cookieMatch ? decodeURIComponent(cookieMatch[1]) : localStorage.getItem('promosapp_city'));
  }, []);

  useEffect(() => {
    if (!city) return;
    const qs = new URLSearchParams({ ciudad: city });
    if (params.q) qs.set('q', params.q);
    if (params.categoria) qs.set('categoria', params.categoria);

    setLoading(true);
    fetch(`/api/search?${qs.toString()}`)
      .then((r) => r.json())
      .then((data) => setResults(Array.isArray(data) ? data : []))
      .finally(() => setLoading(false));
  }, [city, params]);

  if (!city) {
    return (
      <div className="grid min-h-[40vh] place-items-center px-4 text-center text-ink-soft">
        Elegí tu ciudad para poder buscar promociones.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-4 text-lg font-semibold">
        {params.q ? `Resultados para "${params.q}"` : params.categoria ? 'Resultados por categoría' : 'Todas las promos'}
      </h1>

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-52 animate-pulse rounded-card bg-sand-200" />
          ))}
        </div>
      ) : results.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {results.map((p) => (
            <PromoCardReact key={p.id} promo={p} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-ink-soft">No encontramos promociones que coincidan con tu búsqueda.</p>
      )}
    </div>
  );
}
