import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import PromoCardReact from './PromoCardReact';
import type { CategoryData, PromoCardData } from '../lib/promos';
import { FILTROS_GEOLOCALIZADOS, RADIO_CERCA_TUYO_M } from '../lib/promos';

import { discount, expiry } from '../lib/promoDisplay';
import Icon from './Icon';
interface SearchParams {
  q: string | null;
  categoria: string | null;
  filtros: string[];
}

const MapView = lazy(() => import('./MapView'));
export default function SearchResults({
  mapCategories,
  focusSellerId,
}: {
  mapCategories?: CategoryData[];
  focusSellerId?: string;
}) {
  const [order, setOrder] = useState('');
  const [minimo, setMinimo] = useState(0);
  const [radio, setRadio] = useState(0);
  const [city, setCity] = useState<string | null>(null);
  const [filtrosNombres, setFiltrosNombres] = useState<string[]>([]);
  const [results, setResults] = useState<PromoCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useState<SearchParams>({ q: null, categoria: null, filtros: [] });

  useEffect(() => {
    const url = new URL(window.location.href);
    setMinimo(Number(url.searchParams.get('minimo')) || 0);
    setRadio(Number(url.searchParams.get('radio')) || 0);
    setOrder(url.searchParams.get('orden') || '');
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
    () => order === 'cerca' || !!radio || params.filtros.some((f) => FILTROS_GEOLOCALIZADOS.has(f)),
    [params.filtros, radio, order],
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
      { timeout: 8000, maximumAge: 300_000 },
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
      qs.set('radio', String(radio || RADIO_CERCA_TUYO_M));
    }

    let activo = true;
    setLoading(true);
    fetch(`/api/search?${qs.toString()}`)
      .then((r) => r.json())
      .then(
        (data) =>
          activo &&
          setResults(
            Array.isArray(data)
              ? data.filter(
                  (p) => (!radio || (p.distance_m != null && p.distance_m <= radio)) && discount(p) >= minimo,
                )
              : [],
          ),
      )
      .catch(() => activo && setResults([]))
      .finally(() => activo && setLoading(false));
    return () => {
      activo = false;
    };
  }, [city, params, geo, geoResuelto, necesitaGeo, radio, minimo]);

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

  const items = [...results];
  if (order === 'descuento') items.sort((a, b) => discount(b) - discount(a));
  if (order === 'cerca') items.sort((a, b) => (a.distance_m ?? Infinity) - (b.distance_m ?? Infinity));
  if (order === 'fin') items.sort((a, b) => expiry(a) - expiry(b));
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold" aria-live="polite">
          {loading ? 'Buscando…' : items.length + (items.length === 1 ? ' resultado' : ' resultados')} ·{' '}
          {titulo}
        </span>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Ordenar promociones"
            className="min-h-11 rounded-xl border-[#dddde4] text-sm"
            value={order}
            onChange={(e) => setOrder(e.target.value)}
          >
            <option value="">Más recientes</option>
            <option value="descuento">Mayor descuento</option>
            <option value="cerca">Más cerca</option>
            <option value="fin">Termina pronto</option>
          </select>
          <a href={(mapCategories ? '/buscar' : '/mapa') + window.location.search} className="btn-secondary">
            <Icon name={mapCategories ? 'search' : 'map'} size={19} />
            {mapCategories ? 'Lista' : 'Mapa'}
          </a>
        </div>
      </div>
      {necesitaGeo && geoResuelto && !geo && (
        <p>Activá la ubicación para medir distancias o elegí toda la ciudad.</p>
      )}
      {mapCategories && !loading && (
        <div className="relative isolate h-[clamp(288px,45vh,560px)] overflow-hidden rounded-3xl border border-[#e3e6df] bg-[#edf0e8]">
          <Suspense fallback={<p className="p-6">Cargando mapa…</p>}>
            <MapView
              focusSellerId={focusSellerId}
              categories={mapCategories}
              visibleIds={
                params.q || params.categoria || params.filtros.length || minimo || radio
                  ? items.map((p) => p.id)
                  : undefined
              }
            />
          </Suspense>
        </div>
      )}
      {loading ? (
        <div className="h-40 animate-pulse rounded-card bg-sand-200" />
      ) : items.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((p) => (
            <PromoCardReact key={p.id} promo={p} horizontal />
          ))}
        </div>
      ) : (
        <div className="empty-box">
          <img src="/promos/mascot.webp" className="h-32" alt="" />
          <h2>No encontramos promos</h2>
          <p>Probá con otra búsqueda o cambiá los filtros.</p>
          <a className="btn-primary" href="/buscar">
            Limpiar filtros
          </a>
        </div>
      )}
    </section>
  );
}
