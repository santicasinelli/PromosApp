import { useState, useEffect, useRef } from 'react';
import { formatDiasValidos, type PromoCardData } from '../lib/promos';
import { badge, peso, validity } from '../lib/promoDisplay';
import { subscribeFavorites } from '../lib/favoriteStore';
import { api } from '../lib/apiAhorro';
import Oferta from './Oferta';
import LoginPromptModal from './LoginPromptModal';
import FavoriteButton from './FavoriteButton';
import Icon from './Icon';

export default function PromoDrawer() {
  const [p, setPromo] = useState<(PromoCardData & { fromMap?: boolean }) | null>(null);
  const [login, setLogin] = useState(false),
    [auth, setAuth] = useState(false),
    [message, setMessage] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const open = (e: Event) => setPromo((e as CustomEvent).detail);
    const prompt = () => setLogin(true);
    const failed = () => setMessage('No se pudo actualizar Favoritos. Volvé a intentar.');
    window.addEventListener('promosapp:open-promo', open);
    window.addEventListener('promosapp:login-favorite', prompt);
    window.addEventListener('promosapp:favorite-error', failed);
    const unsubscribe = subscribeFavorites((s) => setAuth(s.authenticated));
    return () => {
      unsubscribe();
      window.removeEventListener('promosapp:open-promo', open);
      window.removeEventListener('promosapp:login-favorite', prompt);
      window.removeEventListener('promosapp:favorite-error', failed);
    };
  }, []);
  useEffect(() => {
    if (!p || !dialog.current) return;
    const el = dialog.current;
    el.showModal();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      el.close();
    };
  }, [p]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), 3500);
    return () => clearTimeout(t);
  }, [message]);
  async function share() {
    if (!p) return;
    if (import.meta.env.PUBLIC_PROMOS_DEMO === '1') {
      setMessage('La demo solo se puede ver en esta computadora.');
      return;
    }
    const url = location.origin + '/oferta?id=' + encodeURIComponent(p.id);
    try {
      if (navigator.share) await navigator.share({ title: p.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setMessage('Enlace copiado');
      }
      void api('evento', { promo: p.id, tipo: 'compartir' }).catch(() => {});
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMessage(url);
    }
  }
  const notices = (
    <>
      {login && (
        <LoginPromptModal
          open
          onClose={() => setLogin(false)}
          redirectTo={location.pathname + location.search}
        />
      )}
      {message && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-20 z-50 mx-auto w-fit max-w-full break-all rounded-2xl bg-ink p-4 text-white"
        >
          {message}
        </div>
      )}
    </>
  );
  if (!p) return notices;
  const preview = p.seller.id === 'preview';
  return (
    <dialog
      ref={dialog}
      aria-label={'Detalle de ' + p.title}
      className="m-auto max-h-[92dvh] w-[min(96%,1050px)] rounded-3xl bg-cloud p-3 text-ink backdrop:bg-ink/50 sm:p-6"
      onCancel={(e) => {
        e.preventDefault();
        if (!login) setPromo(null);
      }}
      onClick={(e) => {
        if (!login && e.target === e.currentTarget) setPromo(null);
      }}
    >
      <div>
        <button className="btn-secondary mb-4" onClick={() => setPromo(null)}>
          <Icon name="back" size={18} />
          Volver
        </button>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div className="relative overflow-hidden rounded-3xl bg-blush lg:sticky lg:top-0">
            <img
              src={p.image_url || '/promos/logo.png'}
              alt={p.title}
              className="aspect-[1.35] w-full object-contain"
            />
            <span className="absolute bottom-4 left-4 rounded-full bg-action px-3 py-2 font-extrabold text-white">
              {badge(p)}
            </span>
            {!preview && (
              <div className="absolute right-3 top-3 flex gap-2">
                <FavoriteButton promo={p} />
                <button className="icon-btn" onClick={share} aria-label="Compartir promo">
                  <Icon name="share" />
                </button>
              </div>
            )}
          </div>
          <section className="card min-w-0 space-y-4 break-words p-5 sm:p-7">
            <a
              className="flex items-center gap-2 font-bold text-action"
              href={preview ? undefined : '/comercio/' + p.seller.id}
            >
              {p.seller.business_name}
              <Icon name="arrow" size={16} />
            </a>
            <h2 className="page-title leading-tight">{p.title}</h2>
            {p.exclusiva && <strong className="text-action">Exclusiva de Promos</strong>}
            {p.promo_price != null && (
              <p className="flex flex-wrap items-baseline gap-2">
                <b className="text-3xl text-action">{peso(p.promo_price)}</b>
                {p.original_price != null && p.original_price > p.promo_price && (
                  <del className="text-muted">{peso(p.original_price)}</del>
                )}
              </p>
            )}
            <div className="flex items-center gap-2 rounded-xl bg-blush p-3 font-bold text-action">
              <Icon name="clock" size={19} />
              {validity(p)}
              {p.dias_validos &&
                validity(p) !== formatDiasValidos(p.dias_validos) &&
                ' · ' + formatDiasValidos(p.dias_validos)}
            </div>
            {p.description && (
              <>
                <h3 className="text-lg font-extrabold">Sobre la promo</h3>
                <p className="whitespace-pre-line text-muted">{p.description}</p>
              </>
            )}
            {!preview && (
              <>
                {import.meta.env.PUBLIC_PROMOS_DEMO !== '1' && (
                  <Oferta key={p.id + String(auth)} promo={p.id} auth={auth} />
                )}
                {!p.fromMap && !p.seller.online && (
                  <a className="btn-secondary w-full" href={'/mapa?seller=' + p.seller.id}>
                    <Icon name="map" size={18} />
                    Ver en mapa{' '}
                    {p.distance_m != null &&
                      '· ' +
                        (p.distance_m / 1000).toLocaleString('es-AR', { maximumFractionDigits: 1 }) +
                        ' km'}
                  </a>
                )}
                <a className="btn-primary w-full" href={'/comercio/' + p.seller.id}>
                  Ver perfil del comercio
                </a>
              </>
            )}
          </section>
        </div>
      </div>
      {notices}
    </dialog>
  );
}
