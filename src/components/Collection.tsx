import { useEffect, useState } from 'react';
import { api } from '../lib/apiAhorro';
import { demo, subscribeFavorites, type FavoriteState } from '../lib/favoriteStore';
import { badge, expiry, validity, peso } from '../lib/promoDisplay';
import PromoCardReact from './PromoCardReact';
import { demoShops } from './StoreBenefits';
import Icon from './Icon';

type Profile = {
  seguidos: { comercio: string; comercio_info: { nombre: string } | null }[];
  avisos: { id: string; fecha: string; mensaje: string }[];
  movimientos: { id: string; local: string; promo: string | null; fecha: string; ahorro: number }[];
};
const tabs = { favoritos: ['Promos', 'Comercios'], cupones: ['Activos', 'Usados', 'Próximos'], alertas: [] };
const date = (value: string) =>
  new Date(value).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });

export default function Collection({ section }: { section: keyof typeof tabs }) {
  const [tab, select] = useState(tabs[section][0]);
  const [state, setState] = useState<FavoriteState>();
  const [profile, setProfile] = useState<Profile>();
  const [failed, fail] = useState(false);
  useEffect(() => subscribeFavorites((s) => setState({ ...s })), []);
  const needsProfile = section === 'alertas' || tab === 'Comercios' || tab === 'Usados';
  useEffect(() => {
    if (!needsProfile || !state?.authenticated || profile) return;
    let alive = true;
    api('perfil')
      .then((result) => {
        if (alive) setProfile(result);
      })
      .catch(() => {
        if (alive) fail(true);
      });
    return () => {
      alive = false;
    };
  }, [needsProfile, state?.authenticated, profile]);

  function content() {
    if (!state || state.loading) return <p>Cargando…</p>;
    if (!demo && !state.authenticated)
      return (
        <div className="empty-box">
          <img className="h-36" src="/promos/mascot.webp" alt="" />
          <h2>Ingresá a Promos</h2>
          <p>Accedé a tus promociones guardadas, canjes y avisos.</p>
          <a className="btn-primary" href={'/login?redirect=/' + section}>
            Iniciar sesión
          </a>
        </div>
      );
    if (needsProfile && !profile && !demo)
      return (
        <p role="status">{failed ? 'No pudimos cargar tu información. Volvé a intentar.' : 'Cargando…'}</p>
      );
    if (tab === 'Promos' && state.favorites.length)
      return (
        <div className="grid gap-4 lg:grid-cols-2">
          {state.favorites.map((p) => (
            <PromoCardReact key={p.id} horizontal promo={p} />
          ))}
        </div>
      );
    const shops = demo ? demoShops() : profile?.seguidos;
    if (tab === 'Comercios' && shops?.length)
      return (
        <div className="grid gap-3">
          {shops.map((s) => (
            <a className="btn-secondary justify-start" key={s.comercio} href={'/comercio/' + s.comercio}>
              <Icon name="store" />
              {s.comercio_info?.nombre || 'Ver comercio'}
            </a>
          ))}
        </div>
      );
    if (section === 'alertas' && profile?.avisos.length)
      return (
        <section className="card divide-y p-5">
          {profile.avisos.map((a) => (
            <div key={a.id} className="flex items-center gap-4 py-4">
              <Icon name="bell" />
              <div>
                <strong>{a.mensaje}</strong>
                <p className="text-muted">{date(a.fecha)}</p>
              </div>
            </div>
          ))}
        </section>
      );
    if (tab === 'Usados') {
      const used = profile?.movimientos.filter((m) => m.promo);
      if (used?.length)
        return (
          <section className="card divide-y p-5">
            {used.map((m) => (
              <div key={m.id} className="py-4">
                <strong>
                  {m.local || 'Canje verificado'} · {date(m.fecha)}
                </strong>
                <p>Ahorraste {peso(m.ahorro)}</p>
              </div>
            ))}
          </section>
        );
    }
    if (tab === 'Activos' || tab === 'Próximos') {
      const now = Date.now();
      const items = state.favorites.filter(
        (p) =>
          expiry(p) > now &&
          Number.isFinite(expiry(p)) &&
          (p.inicio ? Date.parse(p.inicio) : 0) > now === (tab === 'Próximos'),
      );
      if (items.length)
        return (
          <div className="grid gap-4 lg:grid-cols-2">
            {items.map((p) => (
              <button
                key={p.id}
                className="grid grid-cols-[minmax(72px,27%)_1fr] overflow-hidden rounded-2xl border border-[#eadfe1] bg-white text-left"
                onClick={() => window.dispatchEvent(new CustomEvent('promosapp:open-promo', { detail: p }))}
              >
                <span className="grid place-items-center break-words border-r-2 border-dashed border-[#e6aaa6] bg-blush p-2 text-center text-lg font-extrabold text-action">
                  {badge(p)}
                </span>
                <span className="grid gap-2 p-4">
                  <span className="text-muted">
                    {p.seller.business_name} · {validity(p)}
                  </span>
                  <strong className="text-lg">{p.title}</strong>
                  <span className="font-bold text-action">Ver condiciones →</span>
                </span>
              </button>
            ))}
          </div>
        );
    }
    return (
      <div className="empty-box">
        <img className="h-32" src="/promos/mascot.webp" alt="" />
        <h2>
          {section === 'cupones'
            ? 'No tenés cupones en esta sección'
            : section === 'alertas'
              ? 'No tenés avisos nuevos'
              : 'Todavía no tenés favoritos'}
        </h2>
        {section !== 'alertas' && <p>Tocá el corazón de una promo para guardarla.</p>}
        <a className="btn-primary" href="/buscar">
          Explorar promos
        </a>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {tabs[section].length > 0 && (
        <div className="inline-flex flex-wrap gap-1 rounded-full bg-[#eeedf0] p-1">
          {tabs[section].map((x) => (
            <button
              key={x}
              aria-pressed={x === tab}
              onClick={() => select(x)}
              className={
                'min-h-11 rounded-full px-3 font-bold sm:px-5 ' +
                (tab === x ? 'bg-action text-white' : 'text-muted')
              }
            >
              {x}
            </button>
          ))}
        </div>
      )}
      {demo && <p className="text-muted">Demo local · Los favoritos se guardan en esta pestaña.</p>}
      {content()}
      {section === 'alertas' && state?.authenticated && (
        <a href="/ahorro" className="btn-secondary">
          Configurar alertas
        </a>
      )}
    </div>
  );
}
