import { useEffect, useLayoutEffect, useRef, useState, lazy, Suspense } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Heart,
  MapPin,
  Store,
  Share2,
  Ellipsis,
  ChevronLeft,
  ChevronRight,
  Copy,
  MessageCircle,
  X,
  Clock3,
  BadgeCheck,
  ArrowUpRight,
  Volume2,
  VolumeX,
  Pause,
  Play,
  Ticket,
  Compass,
} from 'lucide-react';
import { demo, subscribeFavorites, toggleFavorite } from '../lib/favoriteStore';
import {
  type Cursor,
  type Modo,
  type Pagina,
  type Publicacion,
  distancia,
  ubicacion,
  mediosDePago,
  modos,
} from '../lib/descubrir';
import { badge, discount, expiry, peso, validity } from '../lib/promoDisplay';
import { formatDiasValidos } from '../lib/promos';
const useFeedLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const Oferta = lazy(() => import('./Oferta'));
type Sheet = 'detalle' | 'compartir' | 'mas' | 'login';
type Post = Publicacion & { key: string };
type Coords = { lat: number; lon: number };
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const modes = Object.keys(modos) as Modo[];
const motion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const saveData = () => !!(navigator as any).connection?.saveData;
function read<T>(k: string, fallback: T): T {
  try {
    return JSON.parse(sessionStorage.getItem(k) || 'null') ?? fallback;
  } catch {
    return fallback;
  }
}
function remember(k: string, v: unknown) {
  try {
    sessionStorage.setItem(k, JSON.stringify(v));
  } catch {}
}
async function request(body: unknown, signal?: AbortSignal) {
  const res = await fetch('/api/descubrir', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
    keepalive: !signal,
    signal,
  });
  const json = await res.json();
  if (!res.ok) throw Error(json.error || 'No se pudo completar la acción');
  return json;
}
const track = (promo: string, tipo: string, extra = {}) =>
  demo ? Promise.resolve() : request({ promo, tipo, ...extra }).catch(() => {});
const enlaceDe = (p: Publicacion) => location.origin + '/descubrir?id=' + p.id;
// La misma visita continúa al cerrar una hoja o volver del segundo plano.
function useVista(key: string | undefined, id: string | undefined, activo: boolean) {
  const info = useRef({ key: '', visita: '', duracion: 0, vista: undefined as Promise<unknown> | undefined });
  useEffect(() => {
    if (!id || !key || !activo || demo) return;
    if (info.current.key !== key) {
      const visita =
        crypto.randomUUID?.() ??
        'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () =>
          (crypto.getRandomValues(new Uint8Array(1))[0] % 16).toString(16),
        );
      info.current = { key, visita, duracion: 0, vista: undefined };
    }
    const visit = info.current;
    const visita = visit.visita;
    let inicio = 0,
      timer: number;
    function salir() {
      if (!inicio) return;
      clearTimeout(timer);
      const tiempo = (visit.duracion = Math.min(
        300000,
        visit.duracion + Math.round(performance.now() - inicio),
      ));
      inicio = 0;
      if (visit.vista) void visit.vista.then(() => track(id!, 'duracion', { visita, tiempo }));
    }
    function visible() {
      salir();
      if (document.hidden) return;
      inicio = performance.now();
      if (!visit.vista)
        timer = window.setTimeout(
          () => {
            visit.vista = track(id!, 'vista', { visita, tiempo: 800 });
          },
          Math.max(0, 800 - visit.duracion),
        );
    }
    visible();
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('pagehide', salir);
    document.addEventListener('astro:before-swap', salir);
    return () => {
      salir();
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('pagehide', salir);
      document.removeEventListener('astro:before-swap', salir);
    };
  }, [key, id, activo]);
}
function Avatar({ p }: { p: Publicacion }) {
  const s = p.seller;
  return (
    <span className="df-avatar">
      {s.logo_url ? <img src={s.logo_url} alt="" /> : s.business_name.slice(0, 1).toUpperCase()}
    </span>
  );
}
function Clock({ p }: { p: Publicacion }) {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  const minutes = Math.ceil((expiry(p) - now) / 60000);
  return (
    <span className="df-clock">
      <Clock3 size={14} />
      {minutes <= 0
        ? 'Finalizada'
        : minutes <= 240
          ? 'Quedan ' + (minutes >= 60 ? Math.floor(minutes / 60) + ' h ' : '') + (minutes % 60) + ' min'
          : validity(p)}
    </span>
  );
}
function Clip({ url, cover, playing }: { url: string; cover: string; playing: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [pause, setPause] = useState(() => motion() || saveData()),
    [muted, mute] = useState(true),
    [failed, fail] = useState(false);
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const sync = () => {
      if (!playing || pause || document.hidden) el.pause();
      else el.play().catch(() => setPause(true));
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      el.pause();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [playing, pause]);
  if (failed) return <img className="df-photo" src={cover} alt="" />;
  return (
    <>
      <video
        ref={video}
        loop
        playsInline
        muted={muted}
        preload="none"
        poster={cover}
        src={url}
        onError={() => fail(true)}
        aria-label="Video del producto"
      />
      <div className="df-video">
        <button aria-label={pause ? 'Reproducir' : 'Pausar'} onClick={() => setPause(!pause)}>
          {pause ? <Play /> : <Pause />}
        </button>
        <button aria-label={muted ? 'Activar sonido' : 'Silenciar'} onClick={() => mute(!muted)}>
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
      </div>
    </>
  );
}
function Status({
  title,
  body,
  retry,
  label = 'Reintentar',
}: {
  title: string;
  body?: string;
  retry?: () => void;
  label?: string;
}) {
  return (
    <div className="df-status" role="status">
      <img src="/promos/mascot.webp" alt="" />
      <strong>{title}</strong>
      <p>{body}</p>
      {retry && (
        <button className="btn-primary" onClick={retry}>
          {label}
        </button>
      )}
    </div>
  );
}
function Details({
  p,
  auth,
  sheet,
  close,
  notice,
}: {
  p: Post;
  auth: boolean;
  sheet: Sheet;
  close: () => void;
  notice: (s: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const url = enlaceDe(p),
    r = p.seller.campania;
  async function share(copy = false) {
    try {
      if (copy) await navigator.clipboard.writeText(url);
      else await navigator.share({ title: p.title, text: p.title + ' · ' + p.seller.business_name, url });
      void track(p.id, 'compartir');
      close();
      if (copy) notice('Enlace copiado');
    } catch (e: any) {
      if (e.name !== 'AbortError') notice('No pudimos compartir. Copiá el enlace manualmente.');
    }
  }
  return (
    <dialog
      className="df-sheet"
      ref={ref}
      aria-labelledby="df-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <header>
          <h2 id="df-title">
            {sheet === 'compartir'
              ? 'Compartir oferta'
              : sheet === 'login'
                ? 'Guardá lo que te gusta'
                : sheet === 'mas'
                  ? 'Más opciones'
                  : p.title}
          </h2>
          <button aria-label="Cerrar" onClick={close}>
            <X />
          </button>
        </header>
        {sheet === 'login' ? (
          <>
            <p>Ingresá para guardar tus favoritas y personalizar Descubrir.</p>
            <a
              className="btn-primary"
              href={'/login?redirect=' + encodeURIComponent('/descubrir?id=' + p.id)}
            >
              Ingresar
            </a>
          </>
        ) : sheet === 'compartir' ? (
          <>
            <a
              className="df-option"
              href={'https://wa.me/?text=' + encodeURIComponent(p.title + ' · ' + url)}
              target="_blank"
              rel="noreferrer"
              onClick={() => void track(p.id, 'compartir')}
            >
              <MessageCircle />
              WhatsApp
            </a>
            {typeof navigator.share === 'function' && (
              <button className="df-option" onClick={() => share()}>
                <Share2 />
                Compartir con otra aplicación
              </button>
            )}
            <button className="df-option" onClick={() => share(true)}>
              <Copy />
              Copiar enlace
            </button>
            <input readOnly aria-label="Enlace directo" value={url} onFocus={(e) => e.target.select()} />
          </>
        ) : (
          <>
            <p>
              <strong>{p.seller.business_name}</strong> · {p.sucursal || p.seller.address || p.seller.city}
            </p>
            <p>{p.description}</p>
            <p>
              {formatDiasValidos(p.dias_validos)} · {validity(p)}
            </p>
            <p>{mediosDePago(p) || 'Consultá los medios de pago en el local.'}</p>
            {p.banco && (
              <a className="df-option" href="/bancos">
                Ver beneficio de {p.banco} <ArrowUpRight />
              </a>
            )}
            {sheet === 'mas' && (
              <>
                <a className="df-option" href="/mapa">
                  <MapPin />
                  Explorar mapa
                </a>
                <a className="df-option" href="/cupones">
                  <Ticket />
                  Mis cupones
                </a>
              </>
            )}
            {demo ? (
              <div className="panel">
                <h2>{r?.canjeable ? 'Cupón de demostración' : 'Condiciones'}</h2>
                <p>{r?.condiciones || 'Oferta ilustrativa sin validez comercial.'}</p>
                {r?.canjeable && <p>La demo no emite códigos reales.</p>}
              </div>
            ) : (
              <Suspense fallback={<p>Consultando condiciones…</p>}>
                <Oferta promo={p.id} auth={auth} descubrir />
              </Suspense>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
function Story({
  p,
  active,
  playing,
  liked,
  saved,
  like,
  save,
  sheet,
  slide,
  move,
}: {
  p: Post;
  active: boolean;
  playing: boolean;
  liked: boolean;
  saved: boolean;
  like: (only?: boolean) => void;
  save: () => void;
  sheet: (s: Sheet) => void;
  slide: number;
  move: (n: number) => void;
}) {
  const [burst, pop] = useState(0);
  const last = useRef(0),
    start = useRef([0, 0]);
  const s = p.seller,
    r = s.campania,
    exclusive = !!r?.canjeable;
  const products = r?.productos?.filter((x) => x.disponible && x.foto) || [];
  const product = products[slide];
  const old = product?.antes ?? p.original_price,
    price = product?.precio ?? p.promo_price;
  const saving = old != null && price != null && old > price ? Math.round((old - price) * 100) / 100 : null;
  const percent = product && saving ? Math.round((100 * saving) / product.antes) : discount(p);
  const label =
    r?.tipo === 'cantidad'
      ? r.lleva + '×' + r.paga
      : p.offer_label?.match(/\d\s*[×x]\s*\d/i)?.[0] || (percent ? percent + '% OFF' : badge(p));
  const img = product?.foto || p.image_url || '/promos/tandil.webp';
  const title = product?.nombre || p.title;
  const location = ubicacion(p);
  const rule = exclusive ? 'Exclusiva de Promos' : r?.fuente ? 'Recopilada por Promos' : '';
  function change(i: number) {
    move((i + products.length) % products.length);
  }
  function tap(e: React.MouseEvent) {
    if (!active || (e.target as HTMLElement).closest('a,button,input')) return;
    const now = performance.now();
    if (last.current && now - last.current < 340) {
      pop(now);
      like(true);
      last.current = 0;
    } else last.current = now;
  }
  return (
    <article
      className={'df-post' + (exclusive ? ' df-exclusive' : '')}
      aria-label={title}
      aria-hidden={!active}
      ref={(el) => {
        if (el) el.inert = !active;
      }}
      onClick={tap}
      onTouchStart={(e) => {
        start.current = [e.touches[0].clientX, e.touches[0].clientY];
      }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - start.current[0],
          dy = e.changedTouches[0].clientY - start.current[1];
        if (products.length > 1 && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          change(slide + (dx < 0 ? 1 : -1));
          last.current = 0;
        }
      }}
    >
      <div className="df-media" key={img}>
        {active && r?.video && !slide ? (
          <Clip url={r.video} cover={img} playing={playing} />
        ) : (
          <img
            className="df-photo"
            draggable={false}
            alt={title}
            src={img}
            onError={(e) => {
              if (!e.currentTarget.src.endsWith('/promos/tandil.webp'))
                e.currentTarget.src = '/promos/tandil.webp';
            }}
          />
        )}
      </div>
      <div className="df-discount">
        <b>{label}</b>
        {rule && (
          <span>
            {exclusive && <Ticket size={15} />}
            {rule}
          </span>
        )}
      </div>
      {products.length > 1 && (
        <div className="df-carousel">
          <button aria-label="Producto anterior" onClick={() => change(slide - 1)}>
            <ChevronLeft />
          </button>
          <span>
            {slide + 1} / {products.length}
          </span>
          <button aria-label="Producto siguiente" onClick={() => change(slide + 1)}>
            <ChevronRight />
          </button>
        </div>
      )}
      {!!burst && (
        <div key={burst} className="df-burst" aria-hidden="true">
          <Heart fill="#e11b2b" />
          <img alt="" src="/promos/logo.png" />
        </div>
      )}
      <div className="df-rail">
        <button aria-label="Me gusta" aria-pressed={liked} onClick={() => like()}>
          <Heart fill={liked ? 'currentColor' : 'none'} />
        </button>
        <button aria-label="Guardar en favoritos" aria-pressed={saved} onClick={save}>
          <Bookmark fill={saved ? 'currentColor' : 'none'} />
        </button>
        <button aria-label="Compartir" onClick={() => sheet('compartir')}>
          <Share2 />
        </button>
        {location && (
          <a
            aria-label="Cómo llegar"
            href={location}
            target="_blank"
            rel="noreferrer"
            onClick={() => void track(p.id, 'ruta')}
          >
            <MapPin />
          </a>
        )}
        <a aria-label="Ver comercio" href={'/comercio/' + s.id} onClick={() => void track(p.id, 'comercio')}>
          <Store />
        </a>
        <button aria-label="Más opciones" onClick={() => sheet('mas')}>
          <Ellipsis />
        </button>
      </div>
      <div className="df-copy">
        <a className="df-seller" href={'/comercio/' + s.id} onClick={() => void track(p.id, 'comercio')}>
          <Avatar p={p} />
          <span>
            <strong>
              {s.business_name}
              {p.verificado && <BadgeCheck size={17} aria-label="Verificado" fill="#e21b30" />}
            </strong>
            <small>
              {s.online ? 'Tienda online' : p.sucursal || s.address || s.city}
              {p.distance_m != null && ' · ' + distancia(p.distance_m)}
            </small>
          </span>
        </a>
        <h2>{title}</h2>
        <p>{product?.descripcion || p.description || r?.condiciones}</p>
        <div className="df-price">
          {price != null && <strong>{peso(price)}</strong>}
          {saving && <del>{peso(old!)}</del>}
        </div>
        <div className="df-meta">
          {saving && <b>Ahorrás {peso(saving)}</b>}
          <Clock p={p} />
        </div>
        {r?.fuente && !exclusive && (
          <a href={r.fuente} className="df-source" target="_blank" rel="noreferrer">
            Fuente de la oferta ↗
          </a>
        )}
      </div>
      <button className="df-cta" onClick={() => sheet('detalle')}>
        {exclusive ? (
          <>
            <Ticket size={20} /> APLICAR CUPÓN
          </>
        ) : (
          'Ver condiciones'
        )}
        <ArrowUpRight size={18} />
      </button>
    </article>
  );
}
function Sidebar({ p }: { p?: Post }) {
  if (!p) return null;
  const s = p.seller;
  return (
    <aside className="df-aside">
      <a className="df-seller" href={'/comercio/' + s.id} onClick={() => void track(p.id, 'comercio')}>
        <Avatar p={p} />
        <span>
          <strong>
            {s.business_name} {p.verificado && <BadgeCheck size={18} color="#cc1428" />}
          </strong>
          <small>Ver comercio ↗</small>
        </span>
      </a>
      <div>
        <b>Vigencia</b>
        <span>
          {validity(p)} · {formatDiasValidos(p.dias_validos)}
        </span>
      </div>
      <div>
        <b>Medios de pago</b>
        <span>{mediosDePago(p) || 'Consultá en el comercio'}</span>
        {p.banco && <a href="/bancos">Beneficio de {p.banco} ↗</a>}
      </div>
      {!s.online && (
        <div>
          <b>Ubicación</b>
          <span>
            {[p.sucursal || s.address, (p.sucursal || s.address)?.includes(s.city) ? null : s.city]
              .filter(Boolean)
              .join(', ')}
          </span>
          <a href={ubicacion(p)} target="_blank" rel="noreferrer" onClick={() => void track(p.id, 'ruta')}>
            Cómo llegar ↗
          </a>
        </div>
      )}
    </aside>
  );
}
export default function Descubrir({ auth, enlace }: { auth: boolean; enlace: string | null }) {
  const [city, citySet] = useState(''),
    [coords, geo] = useState<Coords | null>(null),
    [mode, select] = useState<Modo>('vos');
  const [modal, setModal] = useState<Sheet>(),
    [message, toast] = useState(''),
    [error, msg] = useState('');
  const [items, set] = useState<Post[]>([]),
    [active, index] = useState(0),
    [slide, move] = useState(0);
  const [likes, setLikes] = useState<Record<string, boolean>>({}),
    [favs, favorite] = useState(new Set<string>());
  const [busy, wait] = useState(false),
    [more, canLoad] = useState(true),
    [generation, restart] = useState(0);
  const scroller = useRef<HTMLDivElement>(null),
    controller = useRef<AbortController | undefined>(undefined),
    cursor = useRef<Cursor | null>(null);
  const serial = useRef(0),
    focus = useRef<string | null>(null),
    lock = useRef(false),
    trimming = useRef(0),
    saving = useRef(false),
    liking = useRef(false);
  const p = items[active];
  const storage = 'promos-feed:' + city + ':' + mode;
  const needsGPS = mode === 'cerca' && !coords;
  useEffect(() => {
    let local = 'Tandil';
    try {
      local = localStorage.getItem('promosapp_city') || local;
    } catch {}
    citySet(local);
    const last = read<Modo>('promos-mode:' + local, 'vos');
    if (!enlace && modes.includes(last)) select(last);
    if (enlace) remember('promos-mode:' + local, 'vos');
    try {
      const pos = JSON.parse(localStorage.getItem('promosapp_coords') || 'null');
      if (pos && Number.isFinite(pos.lat) && Number.isFinite(pos.lon)) {
        // No reutilizar una ubicación guardada si se revocó el permiso.
        navigator.permissions
          ?.query({ name: 'geolocation' })
          .then((permission) => {
            if (permission.state === 'granted') geo({ lat: +pos.lat.toFixed(3), lon: +pos.lon.toFixed(3) });
          })
          .catch(() => {});
      }
    } catch {}
    if (demo) setLikes(read('promos-demo-gustos', {}));
    return subscribeFavorites((x) => favorite(new Set(x.ids)));
  }, []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => toast(''), 2800);
    return () => clearTimeout(t);
  }, [message]);
  useEffect(() => {
    if (p) {
      remember(storage, p.id);
      move(0);
    }
  }, [p?.key]);
  const [gate, block] = useState(true);
  useEffect(() => {
    const check = () => block(!!document.getElementById('city-gate-title'));
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    check();
    return () => observer.disconnect();
  }, []);
  useVista(p?.key, p?.id, !modal && !gate && !!city);
  // Volver a validar la oferta precargada al alcanzar el fin de vigencia.
  const revalidated = useRef('');
  useEffect(() => {
    if (!p || modal || demo) return;
    const remaining = expiry(p) - Date.now() + 5;
    if (!Number.isFinite(remaining) || remaining > 2147483647) return;
    if (remaining <= 0 && revalidated.current === p.id) return;
    const timer = setTimeout(
      () => {
        revalidated.current = p.id;
        restart((x) => x + 1);
      },
      Math.max(0, remaining),
    );
    return () => clearTimeout(timer);
  }, [p?.key, modal]);
  function tab(m: Modo) {
    if (mode === m) return;
    remember('promos-mode:' + city, m);
    select(m);
    restart((x) => x + 1);
  }
  function gps() {
    if (!navigator.geolocation) return msg('Tu navegador no admite ubicación.');
    wait(true);
    msg('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        wait(false);
        geo({ lat: +pos.coords.latitude.toFixed(3), lon: +pos.coords.longitude.toFixed(3) });
      },
      () => {
        wait(false);
        msg('No pudimos acceder a tu ubicación. Seguí explorando en Para vos.');
      },
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 60000 },
    );
  }
  async function load(reset = false) {
    if (!city || needsGPS || (!reset && (lock.current || !more))) return;
    if (reset) controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    lock.current = true;
    wait(true);
    msg('');
    try {
      const last = reset ? undefined : items.at(-1);
      const data: Pagina = await request(
        {
          ciudad: city,
          coords,
          modo: mode,
          cursor: cursor.current,
          foco: focus.current,
          anterior: last?.seller.id,
        },
        ac.signal,
      );
      if (ac.signal.aborted) return;
      if (data.ausente && generation === 0 && enlace) toast('Esta publicación ya no está disponible.');
      const round = cursor.current == null;
      cursor.current = data.cursor;
      if (!data.cursor) focus.current = null;
      let rows = data.items;
      if (last && round && rows[0]?.id === last.id) rows = rows.slice(1);
      const next = rows.map((x) => ({ ...x, key: String(++serial.current) }));
      canLoad(!!data.cursor || (!!next.length && (!reset || next.length > 1)));
      if (reset) set(next);
      else set((old) => old.concat(next));
    } catch (e: any) {
      if (!ac.signal.aborted) msg(e.message || 'No se pudo cargar Descubrir.');
    } finally {
      if (!ac.signal.aborted) {
        lock.current = false;
        wait(false);
      }
    }
  }
  useEffect(() => {
    controller.current?.abort();
    lock.current = false;
    cursor.current = null;
    set([]);
    index(0);
    wait(false);
    msg('');
    canLoad(true);
    trimming.current = 0;
    if (scroller.current) scroller.current.scrollTop = 0;
    const target = generation === 0 && enlace ? enlace : read<string | null>(storage, null);
    focus.current = target && uuid.test(target) ? target : null;
    if (city && !needsGPS) void load(true);
    return () => controller.current?.abort();
  }, [city, mode, coords, generation]);
  useEffect(() => {
    if (!busy && !error && items.length > 0 && active >= items.length - 3 && more) void load();
  }, [items.length, active, busy, more, error]);
  useFeedLayout(() => {
    const el = scroller.current;
    if (!el) return;
    if (trimming.current) {
      el.scrollTop -= el.clientHeight * trimming.current;
      trimming.current = 0;
    } else if (items.length > 52 && active > 32) {
      trimming.current = 20;
      set((list) => list.slice(20));
      index((n) => n - 20);
    }
  }, [items.length, active]);
  function jump(delta: number) {
    const el = scroller.current;
    if (el)
      el.scrollTo({
        top: Math.max(0, active + delta) * el.clientHeight,
        behavior: motion() ? 'instant' : 'smooth',
      });
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        modal ||
        document.querySelector('dialog[open], [role="dialog"]') ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey
      )
        return;
      if (['ArrowDown', 'PageDown', 'ArrowUp', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        jump(['ArrowUp', 'PageUp'].includes(e.key) ? -1 : 1);
      }
    };
    const resize = () => {
      const el = scroller.current;
      if (el) el.scrollTop = active * el.clientHeight;
    };
    window.addEventListener('keydown', key);
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('resize', resize);
    };
  }, [modal, active]);

  useEffect(() => {
    const page = scroller.current?.closest('main');
    if (!page || modal) return;
    let sum = 0;
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return;
      e.preventDefault();
      const now = performance.now();
      if (now - wheelTime.current < 320) return;
      sum += e.deltaMode ? e.deltaY * 40 : e.deltaY;
      if (Math.abs(sum) > 26) {
        jump(Math.sign(sum));
        sum = 0;
        wheelTime.current = now;
      }
    }
    page.addEventListener('wheel', wheel, { passive: false });
    return () => page.removeEventListener('wheel', wheel);
  }, [active, modal]);
  const wheelTime = useRef(-Infinity);
  async function like(only = false) {
    if (!p || liking.current) return;
    if (!auth && !demo) return setModal('login');
    const before = likes[p.id] ?? !!p.gustada;
    if (only && before) return;
    liking.current = true;
    const updated = { ...likes, [p.id]: !before };
    setLikes(updated);
    try {
      if (demo) remember('promos-demo-gustos', updated);
      else await request({ promo: p.id, tipo: before ? 'quitar' : 'gusta' });
    } catch {
      setLikes(likes);
      toast('No pudimos actualizar tu Me gusta.');
    } finally {
      liking.current = false;
    }
  }
  async function save() {
    if (!p || saving.current) return;
    if (!auth && !demo) return setModal('login');
    saving.current = true;
    const ok = await toggleFavorite(p, true);
    saving.current = false;
    toast(
      ok
        ? favs.has(p.id)
          ? 'Quitada de Favoritos'
          : 'Guardada en Favoritos'
        : 'No pudimos actualizar Favoritos.',
    );
  }
  return (
    <main className="df-page">
      <div className="df-intro">
        <div>
          <span>
            <Compass size={20} /> Descubrir
          </span>
          <h1>
            ¿Qué me conviene <em>hoy?</em>
          </h1>
          <p>Todas las ofertas en un mismo lugar</p>
        </div>
        <a href="/mapa">
          <img src="/promos/tandil.webp" alt="" />
          <span>
            <MapPin size={17} />
            {city}
            <ArrowUpRight size={18} />
          </span>
        </a>
      </div>
      <section className="df-stage" aria-label="Descubrir promociones">
        <div className="df-tabs" role="group" aria-label="Elegí las ofertas">
          {modes.map((m) => (
            <button key={m} aria-pressed={mode === m} onClick={() => tab(m)}>
              {modos[m]}
            </button>
          ))}
        </div>
        <div
          className="df-scroll"
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (!el.clientHeight || !items.length || trimming.current) return;
            const n = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / el.clientHeight)));
            if (n !== active) index(n);
          }}
        >
          {items.map((item, i) =>
            Math.abs(i - active) > (typeof navigator !== 'undefined' && saveData() ? 1 : 2) ? (
              <div key={item.key} className="df-placeholder" />
            ) : (
              <Story
                key={item.key}
                p={item}
                active={i === active}
                playing={!modal && !gate}
                liked={likes[item.id] ?? !!item.gustada}
                saved={favs.has(item.id)}
                like={like}
                save={save}
                sheet={setModal}
                slide={active === i ? slide : 0}
                move={move}
              />
            ),
          )}
        </div>
        {!p &&
          (busy || !city ? (
            <Status title="Buscando ofertas…" />
          ) : needsGPS ? (
            <Status
              title="Explorá a 5 km a la redonda"
              body={error || 'Usamos tu ubicación aproximada para ordenar las promociones cercanas.'}
              retry={gps}
              label="Usar mi ubicación"
            />
          ) : error ? (
            <Status title="Algo salió mal" body={error} retry={() => restart((x) => x + 1)} />
          ) : (
            <Status
              title={mode === 'hoy' ? 'No hay ofertas que terminen hoy' : 'No encontramos ofertas acá'}
              body={city}
              retry={() => (mode === 'vos' ? restart((x) => x + 1) : tab('vos'))}
              label={mode === 'vos' ? 'Volver a buscar' : 'Ver Para vos'}
            />
          ))}
        {p && error && (
          <button className="df-toast" onClick={() => load()}>
            Reintentar carga
          </button>
        )}
        {message && (
          <span role="status" className="df-toast">
            {message}
          </span>
        )}
        <span className="sr-only" aria-live="polite">
          {p?.title}
        </span>
      </section>
      <div className="df-side">
        <Sidebar p={p} />
        {p && (
          <div className="df-buttons">
            <button aria-label="Oferta anterior" disabled={!active} onClick={() => jump(-1)}>
              <ArrowUp />
            </button>
            <button
              aria-label="Oferta siguiente"
              disabled={active >= items.length - 1}
              onClick={() => jump(1)}
            >
              <ArrowDown />
            </button>
          </div>
        )}
      </div>
      {p && modal && (
        <Details p={p} auth={auth} sheet={modal} close={() => setModal(undefined)} notice={toast} />
      )}
    </main>
  );
}
