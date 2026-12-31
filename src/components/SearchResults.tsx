import { useEffect, useMemo, useRef, useState } from 'react';
import HomePromoCard from './HomePromoCard';
import { catalog } from '../lib/productCatalog';
import type { CatalogResults } from '../lib/catalogSearch';
import { FILTROS_GEOLOCALIZADOS, RADIO_CERCA_TUYO_M } from '../lib/promos';

const orders = [
  { value: '', label: 'Relevancia' },
  { value: 'precio', label: 'Menor precio' },
  { value: 'recientes', label: 'Más recientes' },
  { value: 'vencimiento', label: 'Por vencimiento' },
  { value: 'cercanos', label: 'Más cercanos' },
];

function OrderPanel({ order, onChange }: { order: string; onChange: (value: string) => void }) {
  const panel = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label="Ordenar por"
        onClick={() => panel.current?.showModal()}
        className="flex shrink-0 items-center gap-2 rounded-full border border-brand/20 bg-white px-3 py-2.5 text-sm font-semibold text-brand shadow-sm hover:bg-brand/5">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4" />
        </svg>
        {order ? orders.find(o => o.value === order)?.label : 'Ordenar'}
      </button>
      <dialog ref={panel} aria-labelledby="order-heading"
        onClick={e => { if (e.target === e.currentTarget) panel.current?.close(); }}
        className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-[min(90vw,360px)] rounded-l-3xl bg-white p-0 text-ink shadow-2xl backdrop:bg-black/35">
        <div className="min-h-full p-5 pt-[calc(20px+env(safe-area-inset-top))]">
          <div className="mb-5 flex items-center justify-between">
            <h2 id="order-heading" className="text-xl font-bold">Ordenar por</h2>
            <button type="button" aria-label="Cerrar" className="h-10 w-10 rounded-full bg-sand-100 text-2xl" onClick={() => panel.current?.close()}>×</button>
          </div>
          {orders.map(o => (
            <button key={o.value} type="button" aria-pressed={order === o.value}
              className="mb-2 flex w-full items-center justify-between rounded-2xl px-4 py-4 text-left font-medium hover:bg-sand-100 aria-pressed:bg-brand/10 aria-pressed:font-bold aria-pressed:text-brand"
              onClick={() => { onChange(o.value); panel.current?.close(); }}>
              {o.label}
              {order === o.value && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      </dialog>
    </>
  );
}

function ShopLogo({ shop }: { shop: CatalogResults['shops'][number] }) {
  const [failed, setFailed] = useState(false);
  if (!shop.logo || failed) return <span className="line-clamp-3 break-words px-1 text-xs font-bold">{shop.name}</span>;
  return <img src={shop.logo} alt="" draggable={false} onError={() => setFailed(true)} className="h-full w-full object-cover" />;
}

export default function SearchResults({ search }: { search: string }) {
  return <Results key={search} search={search} />;
}

function readCachedCoords(): { lat: number; lon: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('promosapp_coords');
    if (!raw) return null;
    const c = JSON.parse(raw);
    if (typeof c?.lat === 'number' && typeof c?.lon === 'number') {
      return { lat: c.lat, lon: c.lon };
    }
  } catch {
    /* ignore */
  }
  return null;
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
  // "Hoy" es un filtro de la UI (no vive en la tabla `filtros`): filtra las
  // promos activas cuya vigencia (días de semana o fechas puntuales) incluye hoy.
  const [hoy, setHoy] = useState(() => params.getAll('filtro').includes('hoy'));
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const activeFilters = useMemo(() => {
    const base = params.getAll('filtro').filter(f => f !== 'hoy');
    return hoy ? [...base, 'hoy'] : base;
  }, [params, hoy]);
  const activeFiltersKey = activeFilters.join(',');
  const necesitaGeo = activeFilters.some(f => FILTROS_GEOLOCALIZADOS.has(f));
  const necesitaCoords = necesitaGeo || order === 'cercanos';

  useEffect(() => {
    const cookie = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
    setCity(cookie ? decodeURIComponent(cookie[1]) : localStorage.getItem('promosapp_city'));
  }, []);

  useEffect(() => {
    const active = activeFiltersKey ? activeFiltersKey.split(',') : [];
    if (!active.length) {
      setFiltrosNombres([]);
      return;
    }
    fetch('/api/filtros').then(r => r.json()).then(({ filtros }: { filtros: { slug: string; nombre: string }[] }) => {
      const names = new Map(filtros.map(f => [f.slug, f.nombre]));
      names.set('hoy', 'Hoy');
      setFiltrosNombres(active.map(f => names.get(f) ?? f));
    }).catch(() => setFiltrosNombres(active));
  }, [activeFiltersKey]);

  // Si ya hay ubicación guardada (al elegir ciudad o abrir el mapa) se usa
  // desde el primer fetch para mostrar la distancia/dirección más cercana.
  const [geo, setGeo] = useState<{ lat: number; lon: number } | null>(() => readCachedCoords());
  // El geolocalizador siempre "termina", para bien o para mal. Si se marca
  // apenas se intenta (no solo al éxito) el pedido de búsqueda no queda
  // esperando para siempre y el usuario ve el empty state en vez de skeletons
  // infinitos cuando el permiso está denegado o no hay GPS.
  const [geoResuelto, setGeoResuelto] = useState(() => readCachedCoords() !== null);

  useEffect(() => {
    if (!necesitaCoords || geoResuelto) return;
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
      for (const value of params.getAll(key)) {
        if (key === 'filtro' && value === 'hoy') continue;
        qs.append(key, value);
      }
    }
    if (hoy) qs.append('filtro', 'hoy');
    if (order) qs.set('orden', order);
    if (shop) qs.set('comercio', shop);
    if (geo) {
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
  }, [city, params, geo, geoResuelto, necesitaGeo, necesitaCoords, hoy, order, shop, offset, retry]);

  function toggleHoy() {
    const next = !hoy;
    setHoy(next);
    setOffset(0);
    const urlParams = new URLSearchParams(params);
    const filters = urlParams.getAll('filtro').filter(f => f !== 'hoy');
    if (next) filters.push('hoy');
    urlParams.delete('filtro');
    for (const f of filters) urlParams.append('filtro', f);
    const qs = urlParams.toString();
    window.history.replaceState({}, '', '/buscar' + (qs ? '?' + qs : ''));
  }

  const title = q ? 'Resultados para “' + q + '”' : group?.name || filtrosNombres.join(' · ') || 'Todas las promos';
  const href = (slug?: string) => {
    const next = new URLSearchParams(params);
    const filters = next.getAll('filtro').filter(f => f !== 'hoy');
    if (hoy) filters.push('hoy');
    next.delete('filtro');
    for (const f of filters) next.append('filtro', f);
    if (slug) next.set('tipo', slug);
    else next.delete('tipo');
    return '/buscar?' + next;
  };
  const types = group?.types.filter(t => t.showWhenEmpty || data?.counts[t.slug] || t === item) ?? [];
  const selectedShop = data?.shops.find(s => s.id === shop);
  const chip = (active: boolean) => 'rounded-full border px-3 py-2 text-[13px] font-semibold transition ' +
    (active ? 'border-brand bg-brand text-white' : 'border-sand-200 bg-white hover:border-brand/50');
  if (city === null) return <p className="p-8 text-center">Elegí tu ciudad para buscar promociones.</p>;

  return (
    <div className="mx-auto max-w-6xl px-4 py-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 break-words text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
        {(q || group || activeFilters.length > 0) && <a href="/buscar" className="shrink-0 text-sm font-semibold text-brand">Ver todo</a>}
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
      {data && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="min-w-0 break-words text-sm text-ink-soft" aria-live="polite">
            {data.total} {data.total === 1 ? 'promo' : 'promos'} en {selectedShop?.name ?? (data.shopCount === 1 ? '1 comercio' : data.shopCount + ' comercios')}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-pressed={hoy}
              title="Mostrar solo promos válidas hoy"
              onClick={toggleHoy}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2.5 text-sm font-semibold shadow-sm transition-colors ${
                hoy
                  ? 'border-brand bg-brand text-white hover:bg-brand-dark'
                  : 'border-brand/20 bg-white text-brand hover:bg-brand/5'
              }`}
            >
              Hoy
            </button>
            <OrderPanel order={order} onChange={value => { setOrder(value); setOffset(0); }} />
          </div>
        </div>
      )}
      {data && data.shops.length > 0 && (
        <>
          <section aria-label="Comercios populares" className="-mx-1 flex snap-x items-center gap-3 overflow-x-auto scroll-px-1 px-1 py-3 [scrollbar-width:thin] sm:gap-4">
            {data.shops.map(s => (
              <button key={s.id} type="button" aria-label={s.name} aria-pressed={shop === s.id}
                title={s.name + ' · ' + s.count + (s.count === 1 ? ' promo' : ' promos')}
                onClick={() => { setShop(shop === s.id ? '' : s.id); setOffset(0); }}
                className="grid h-16 w-16 shrink-0 snap-start place-items-center overflow-hidden rounded-2xl bg-white shadow-[0_2px_9px_#231f1a1a] ring-1 ring-black/5 transition hover:-translate-y-0.5 active:scale-95 aria-pressed:ring-2 aria-pressed:ring-brand aria-pressed:ring-offset-2 sm:h-20 sm:w-20 sm:rounded-3xl">
                <ShopLogo shop={s} />
              </button>
            ))}
          </section>
          {shop && <button type="button" className="py-1 text-sm font-semibold text-brand" onClick={() => { setShop(''); setOffset(0); }}>Ver todos los comercios</button>}
        </>
      )}
      {data && order === 'cercanos' && geoResuelto && !geo && (
        <p className="mt-2 text-xs text-ink-soft">
          Activá tu ubicación para ordenar por cercanía.
        </p>
      )}
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-busy={loading}>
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
          <p>{necesitaGeo && !geo ? 'Activá la ubicación para ver promos cerca tuyo.' : hoy ? 'No hay promos válidas para hoy.' : 'No encontramos promos para esta búsqueda.'}</p>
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
