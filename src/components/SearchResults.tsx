import { useEffect, useMemo, useState } from 'react';
import PromoCardReact from './PromoCardReact';
import type { PromoCardData } from '../lib/promos';
import { FILTROS_GEOLOCALIZADOS, RADIO_CERCA_TUYO_M } from '../lib/promos';

interface SearchParams {
  q: string | null;
  categoria: string | null;
  filtros: string[];
}

export default function SearchResults() {
  const [city, setCity] = useState<string | null>(null);
  const [filtrosNombres, setFiltrosNombres] = useState<string[]>([]);
  const [results, setResults] = useState<PromoCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useState<SearchParams>({ q: null, categoria: null, filtros: [] });

  useEffect(() => {
    const url = new URL(window.location.href);
    setParams({
      q: url.searchParams.get('q'),
      categoria: url.searchParams.get('categoria'),
      filtros: url.searchParams.getAll('filtro'),
    });

    const cookieMatch = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
    setCity(cookieMatch ? decodeURIComponent(cookieMatch[1]) : localStorage.getItem('promosapp_city'));

    // Los nombres de los filtros activos se resuelven aparte (el catálogo viene
    // de la base); el geolocalizador y la búsqueda arrancan igual con lo que haya.
    fetch('/api/filtros')
      .then((r) => r.json())
      .then((data: { filtros?: { slug: string; nombre: string }[] }) => {
        const active = new URL(window.location.href).searchParams.getAll('filtro');
        // "hoy" no vive en el catálogo (depende del día, no de la promo), así
        // que su nombre se resuelve acá para que el título lo muestre.
        const ESPECIALES: Record<string, string> = { hoy: 'Hoy' };
        const porSlug = new Map((data.filtros ?? []).map((f) => [f.slug, f.nombre]));
        const names = active
          .map((slug) => porSlug.get(slug) ?? ESPECIALES[slug])
          .filter((n): n is string => Boolean(n));
        setFiltrosNombres(names);
      })
      .catch(() => {});
  }, []);

  const necesitaGeo = useMemo(
    () => params.filtros.some((f) => FILTROS_GEOLOCALIZADOS.has(f)),
    [params.filtros]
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
    for (const f of params.filtros) qs.append('filtro', f);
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
    : filtrosNombres.length > 0
      ? filtrosNombres.join(' · ')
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
