import { useEffect, useMemo, useState } from 'react';
import PromoCardReact from './PromoCardReact';
import type { PromoCardData } from '../lib/promos';
import { FILTROS_GEOLOCALIZADOS, RADIO_CERCA_TUYO_M } from '../lib/promos';

interface SearchParams {
  q: string | null;
  categoria: string | null;
  filtro: string | null;
}

export default function SearchResults() {
  const [city, setCity] = useState<string | null>(null);
  const [filtroNombre, setFiltroNombre] = useState<string | null>(null);
  const [results, setResults] = useState<PromoCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useState<SearchParams>({ q: null, categoria: null, filtro: null });

  useEffect(() => {
    const url = new URL(window.location.href);
    setParams({
      q: url.searchParams.get('q'),
      categoria: url.searchParams.get('categoria'),
      filtro: url.searchParams.get('filtro'),
    });

    const cookieMatch = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
    setCity(cookieMatch ? decodeURIComponent(cookieMatch[1]) : localStorage.getItem('promosapp_city'));

    // "Cerca tuyo" necesita la ubicación del usuario. El geolocalizador es
    // asíncrono y no siempre está disponible (permiso denegado, sin GPS), así
    // que el nombre del filtro se resuelve aparte y la búsqueda igual arranca
    // con lo que haya.
    fetch('/api/filtros')
      .then((r) => r.json())
      .then((data: { filtros?: { slug: string; nombre: string }[] }) => {
        const slug = new URL(window.location.href).searchParams.get('filtro');
        const found = data.filtros?.find((f) => f.slug === slug);
        if (found) setFiltroNombre(found.nombre);
      })
      .catch(() => {});
  }, []);

  const necesitaGeo = useMemo(
    () => !!params.filtro && FILTROS_GEOLOCALIZADOS.has(params.filtro),
    [params.filtro]
  );

  const [geo, setGeo] = useState<{ lat: number; lon: number } | null>(null);
  // El geolocalizador siempre "termina", para bien o para mal. Si se marca
  // apenas se intenta (no solo al éxito) el pedido de búsqueda no queda
  // esperando para siempre y el usuario ve el empty state en vez de skeletons
  // infinitos cuando el permiso está denegado o no hay GPS.
  const [geoResuelto, setGeoResuelto] = useState(false);

  useEffect(() => {
    if (!necesitaGeo || geoResuelto) return;
    if (!navigator.geolocation) {
      setGeoResuelto(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeo({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setGeoResuelto(true);
      },
      () => setGeoResuelto(true),
      { timeout: 8000, maximumAge: 300_000 }
    );
  }, [necesitaGeo, geoResuelto]);

  useEffect(() => {
    if (!city) return;
    if (necesitaGeo && !geoResuelto) return; // esperar la ubicación: sin ella "Cerca tuyo" no significa nada
    const qs = new URLSearchParams({ ciudad: city });
    if (params.q) qs.set('q', params.q);
    if (params.categoria) qs.set('categoria', params.categoria);
    if (params.filtro) qs.set('filtro', params.filtro);
    if (necesitaGeo && geo) {
      qs.set('lat', String(geo.lat));
      qs.set('lon', String(geo.lon));
      qs.set('radio', String(RADIO_CERCA_TUYO_M));
    }

    setLoading(true);
    fetch(`/api/search?${qs.toString()}`)
      .then((r) => r.json())
      .then((data) => setResults(Array.isArray(data) ? data : []))
      .catch(() => setResults([]))
      .finally(() => setLoading(false));
  }, [city, params, geo, geoResuelto, necesitaGeo]);

  if (!city) {
    return (
      <div className="grid min-h-[40vh] place-items-center px-4 text-center text-ink-soft">
        Elegí tu ciudad para poder buscar promociones.
      </div>
    );
  }

  const titulo = params.q
    ? `Resultados para "${params.q}"`
    : filtroNombre
      ? filtroNombre
      : params.categoria
        ? 'Resultados por categoría'
        : 'Todas las promos';

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-4 text-lg font-semibold">{titulo}</h1>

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
        <p className="text-sm text-ink-soft">
          {necesitaGeo
            ? 'No encontramos promociones cerca tuyo.'
            : 'No encontramos promociones que coincidan con tu búsqueda.'}
        </p>
      )}
    </div>
  );
}
