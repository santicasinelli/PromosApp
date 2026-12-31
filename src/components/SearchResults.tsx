import { useEffect, useMemo, useState } from 'react';
import HomePromoCard from './HomePromoCard';
import { catalog } from '../lib/productCatalog';
import type { CatalogResults } from '../lib/catalogSearch';
import { FILTROS_GEOLOCALIZADOS, RADIO_CERCA_TUYO_M } from '../lib/promos';

export default function SearchResults({ search }: { search: string }) {
  return <Results key={search} search={search} />;
}

function Results({ search }: { search: string }) {
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const q = params.get('q')?.trim();
  const group = catalog.find(g => g.slug === params.get('categoria'));
  const item = group?.types.find(t => t.slug === params.get('tipo'));
  const [city, setCity] = useState<string | null>();
  const [filtrosNombres, setFiltrosNombres] = useState<string[]>([]);
  const [data, setData] = useState<CatalogResults>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [shop, setShop] = useState('');
  const [order, setOrder] = useState('');
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const necesitaGeo = params.getAll('filtro').some(f => FILTROS_GEOLOCALIZADOS.has(f));
  const necesitaCoords = necesitaGeo || order === 'cercanos';

  useEffect(() => {
    const cookie = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
    setCity(cookie ? decodeURIComponent(cookie[1]) : localStorage.getItem('promosapp_city'));
    const active = params.getAll('filtro');
    if (!active.length) return;
    fetch('/api/filtros').then(r => r.json()).then(({ filtros }: { filtros: { slug: string; nombre: string }[] }) => {
      const names = new Map(filtros.map(f => [f.slug, f.nombre]));
      names.set('hoy', 'Hoy');
      setFiltrosNombres(active.map(f => names.get(f) ?? f));
    }).catch(() => setFiltrosNombres(active));
  }, [params]);

  const [geo, setGeo] = useState<{ lat: number; lon: number } | null>(null);
  // El geolocalizador siempre "termina", para bien o para mal. Si se marca
  // apenas se intenta (no solo al éxito) el pedido de búsqueda no queda
  // esperando para siempre y el usuario ve el empty state en vez de skeletons
  // infinitos cuando el permiso está denegado o no hay GPS.
  const [geoResuelto, setGeoResuelto] = useState(false);

  useEffect(() => {
    if (!necesitaCoords || geoResuelto) return;
    // Reutilizamos la ubicación ya guardada al elegir ciudad o abrir el mapa
    // para no volver a pedir permiso solo por ordenar por cercanía.
    try {
      const raw = localStorage.getItem('promosapp_coords');
      if (raw) {
        const cached = JSON.parse(raw);
        if (typeof cached?.lat === 'number' && typeof cached?.lon === 'number') {
          setGeo({ lat: cached.lat, lon: cached.lon });
          setGeoResuelto(true);
          return;
        }
      }
    } catch {
      /* ignore */
    }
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
  }, [necesitaCoords, geoResuelto]);

  useEffect(() => {
    if (!city || (necesitaCoords && !geoResuelto)) return;
    const controller = new AbortController();
    const qs = new URLSearchParams({ ciudad: city, catalogo: '1', limite: '24', desde: String(offset) });
    for (const key of ['q', 'categoria', 'tipo', 'filtro']) {
      for (const value of params.getAll(key)) qs.append(key, value);
    }
    if (order) qs.set('orden', order);
    if (shop) qs.set('comercio', shop);
    if (necesitaCoords && geo) {
      qs.set('lat', String(geo.lat));
      qs.set('lon', String(geo.lon));
      if (necesitaGeo) qs.set('radio', String(RADIO_CERCA_TUYO_M));
    }
    setLoading(true);
    setError(false);
    fetch('/api/search?' + qs, { signal: controller.signal })
      .then(r => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((next: CatalogResults) => {
        if (controller.signal.aborted) return;
        setData(prev => offset && prev ? { ...next, rows: [...prev.rows, ...next.rows] } : next);
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [city, params, geo, geoResuelto, necesitaGeo, necesitaCoords, order, shop, offset, retry]);

  const title = q ? 'Resultados para “' + q + '”' : group?.name || filtrosNombres.join(' · ') || 'Todas las promos';
  const href = (slug?: string) => {
    const next = new URLSearchParams(params);
    if (slug) next.set('tipo', slug);
    else next.delete('tipo');
    return '/buscar?' + next;
  };
  const types = group?.types.filter(t => t.showWhenEmpty || data?.counts[t.slug] || t === item) ?? [];
  const selectClass = 'min-w-0 truncate rounded-full border-sand-200 bg-white py-2.5 pl-3 pr-8 text-sm font-medium focus:border-brand focus:ring-brand';
  const chip = (active: boolean) => 'rounded-full border px-3 py-2 text-[13px] font-semibold transition ' +
    (active ? 'border-brand bg-brand text-white' : 'border-sand-200 bg-white hover:border-brand/50');
  if (city === null) return <p className="p-8 text-center">Elegí tu ciudad para buscar promociones.</p>;

  return (
    <div className="mx-auto max-w-6xl px-4 py-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 break-words text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
        {(q || group || params.has('filtro')) && <a href="/buscar" className="shrink-0 text-sm font-semibold text-brand">Ver todo</a>}
      </div>
      {group && types.length > 0 && (
        <nav aria-label="Tipos de producto" className="mt-3 flex flex-wrap gap-2">
          <a href={href()} className={chip(!item)} aria-current={!item ? 'page' : undefined}>Todo <span className="font-normal opacity-80">{data?.groupTotal}</span></a>
          {types.map(t => (
            <a key={t.slug} href={href(t.slug)} className={chip(t === item)}
              aria-current={t === item ? 'page' : undefined} title={t.examples || undefined}>
              {t.name} {data && <span className="ml-1 font-normal opacity-80">{data.counts[t.slug] ?? 0}</span>}
            </a>
          ))}
        </nav>
      )}
      {data && data.shops.length > 0 && (
        <>
          <p className="mt-3 text-sm text-ink-soft" aria-live="polite">
            {data.total} {data.total === 1 ? 'promo' : 'promos'} en {shop || data.shops.length === 1 ? '1 comercio' : data.shops.length + ' comercios'}
          </p>
          <div className="mt-3 flex gap-2">
            {data.shops.length > 1 && (
              <select aria-label="Comercio" className={selectClass + ' flex-1 sm:max-w-xs'} value={shop}
                onChange={e => { setShop(e.target.value); setOffset(0); }}>
                <option value="">Todos los comercios</option>
                {data.shops.map(s => <option key={s.id} value={s.id}>{s.name} ({s.count})</option>)}
              </select>
            )}
            <select aria-label="Ordenar por" className={selectClass} value={order}
              onChange={e => { setOrder(e.target.value); setOffset(0); }}>
              <option value="">Relevancia</option>
              <option value="precio">Menor precio</option>
              <option value="recientes">Más recientes</option>
              <option value="vencimiento">Por vencimiento</option>
              <option value="cercanos">Más cercanos</option>
            </select>
          </div>
          {order === 'cercanos' && geoResuelto && !geo && (
            <p className="mt-2 text-xs text-ink-soft">
              Activá tu ubicación para ordenar por cercanía.
            </p>
          )}
        </>
      )}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-busy={loading}>
        {(!loading || offset > 0) && data?.rows.map(p => <HomePromoCard key={p.id} promo={p} showProduct />)}
        {loading && [1,2,3,4].map(i => <div key={i} className="h-52 animate-pulse rounded-card bg-sand-200" />)}
      </div>
      {error ? (
        <div className="py-6 text-center" role="alert">
          <p>No pudimos cargar las promociones.</p>
          <button className="mt-2 font-semibold text-brand" onClick={() => setRetry(retry + 1)}>Reintentar</button>
        </div>
      ) : !loading && data && (data.total === 0 ? (
        <div className="py-8 text-center text-ink-soft">
          <p>{necesitaGeo && !geo ? 'Activá la ubicación para ver promos cerca tuyo.' : 'No encontramos promos para esta búsqueda.'}</p>
          <a className="mt-3 inline-block font-semibold text-brand" href={item ? href() : '/buscar'}>
            {item ? 'Ver toda la categoría' : 'Explorar todas las promos'}
          </a>
        </div>
      ) : data.rows.length < data.total && (
        <button className="mx-auto my-6 block rounded-full bg-brand px-6 py-3 font-semibold text-white"
          onClick={() => setOffset(data.rows.length)}>Ver más promos</button>
      ))}
    </div>
  );
}
