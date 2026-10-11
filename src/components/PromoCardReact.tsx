import { useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { PromoCardData } from '../lib/promos';
import { subscribeFavorites, toggleFavorite } from '../lib/favoriteStore';
import LoginPromptModal from './LoginPromptModal';

export default function PromoCardReact({ promo, showFavorite = true }: { promo: PromoCardData; showFavorite?: boolean }) {
  const offerLabel = promo.offer_label?.trim();
  const sellerLogo = promo.seller.logo_url;
  const [fav, setFav] = useState(false);
  const [auth, setAuth] = useState(false);
  const [loginPromptOpen, setLoginPromptOpen] = useState(false);
  const [loginRedirect, setLoginRedirect] = useState('/');

  useEffect(() => {
    return subscribeFavorites((s) => {
      setFav(s.ids.has(promo.id));
      setAuth(s.authenticated);
    });
  }, [promo.id]);

  function onHeartClick(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!auth) {
      // Sin sesión se incentiva a entrar antes de cortar con un redirect: la
      // vista (LoginPromptModal) explica por qué hace falta la cuenta.
      setLoginRedirect(`${window.location.pathname}${window.location.search}`);
      setLoginPromptOpen(true);
      return;
    }
    void toggleFavorite(promo);
  }

  function onHeartKey(e: KeyboardEvent<HTMLSpanElement>) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      if (!auth) {
        setLoginPromptOpen(true);
        return;
      }
      void toggleFavorite(promo);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('promosapp:open-promo', { detail: promo }))}
        className="promo-card group w-full overflow-hidden rounded-card border border-sand-300 bg-white text-left shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_28px_rgba(35,31,26,0.13)]"
      >
        {/* Image area 3:4 (vertical) */}
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-sand-200">
          {promo.image_url ? (
            <img
              src={promo.image_url}
              alt={promo.title}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
            />
          ) : (
            <div className="grid h-full place-items-center text-ink-soft/50">Sin imagen</div>
          )}

          {/* Logo de exclusiva: cuadro chico pegado a la esquina superior
              izquierda de la foto. Con `object-cover` en un cuadro cuadrado se
              recorta arriba y abajo, que es lo que se quiere. Sin fondo ni
              sombra detrás. */}
          {promo.exclusiva && (
            <span
              title="Promo exclusiva"
              className="pointer-events-none absolute left-1.5 top-1.5 z-10 block h-6 w-6 overflow-hidden sm:h-8 sm:w-8"
            >
              <img
                src="/logoexclusiva.webp"
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
                draggable={false}
              />
            </span>
          )}

          {/* GOLD: pegado arriba a la izquierda; si hay logo de exclusiva se
              corre un poco más abajo para no quedar debajo. */}
          {promo.is_gold && (
            <span
              className={`absolute z-10 rounded-md bg-brand px-2 py-0.5 text-[10px] font-bold italic text-white shadow-sm sm:px-2.5 sm:py-1 sm:text-[11px] ${
                promo.exclusiva ? 'left-1.5 top-10 sm:top-12' : 'left-1.5 top-1.5 sm:top-2'
              }`}
            >
              GOLD
            </span>
          )}

          {/* Oferta, sobre la imagen y pegada al borde izquierdo */}
          {offerLabel && (
            <span className="absolute bottom-2.5 left-0 max-w-[calc(100%-0.625rem)] truncate rounded-r-md bg-offer px-1.5 py-0.5 text-[9px] font-extrabold uppercase italic leading-tight text-ink shadow-sm sm:px-2 sm:text-[10px]">
              {offerLabel}
            </span>
          )}
        </div>

        {/* Footer: logo + nombre a la izquierda, "Ver más" a la derecha. El
            resto de la promo se ve al abrirla. */}
        <div className="flex min-h-10 items-center gap-2 p-2 sm:min-h-11 sm:p-2.5">
          {sellerLogo && (
            <img
              src={sellerLogo}
              alt=""
              className="h-6 w-6 shrink-0 rounded-md object-cover ring-1 ring-sand-300 sm:h-7 sm:w-7"
              loading="lazy"
              draggable={false}
            />
          )}
          <p className="min-w-0 flex-1 truncate font-display text-[13px] font-normal leading-tight tracking-wide text-ink sm:text-[15px]">
            {promo.seller.business_name}
          </p>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-600 text-white transition-colors group-hover:bg-red-700 sm:h-7 sm:w-7">
            <svg className="h-3.5 w-3.5 sm:h-4 sm:w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </span>
        </div>
      </button>

      {/* Corazón de favoritas: arriba a la derecha de la imagen, hermano del
          botón (no anida interactivos). Contorno rojo con relleno blanco; al
          agregar a favoritas el relleno pasa a rojo. Si no hay sesión, lleva
          al login. */}
      {showFavorite && (
        <span
          role="button"
          tabIndex={0}
          aria-pressed={fav}
          aria-label={fav ? 'Quitar de favoritas' : 'Agregar a favoritas'}
          onClick={onHeartClick}
          onKeyDown={onHeartKey}
          className={`absolute right-1.5 top-1.5 z-20 grid h-6 w-6 cursor-pointer place-items-center rounded-full bg-white/95 text-red-600 shadow-sm transition-all duration-200 hover:scale-110 active:scale-95 sm:right-2 sm:top-2 sm:h-7 sm:w-7 ${
            fav ? 'ring-2 ring-red-600' : 'ring-1 ring-red-600/40'
          }`}
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill={fav ? 'currentColor' : 'white'} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
          </svg>
        </span>
      )}

      <LoginPromptModal
        open={loginPromptOpen}
        onClose={() => setLoginPromptOpen(false)}
        redirectTo={loginRedirect}
      />
    </div>
  );
}