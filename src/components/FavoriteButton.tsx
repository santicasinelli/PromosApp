import { useState, useEffect } from 'react';
import { demo, subscribeFavorites, toggleFavorite } from '../lib/favoriteStore';
import type { PromoCardData } from '../lib/promos';
import Icon from './Icon';

export default function FavoriteButton({ promo }: { promo: PromoCardData }) {
  const [saved, setSaved] = useState(false),
    [auth, setAuth] = useState(false),
    [busy, setBusy] = useState(true);
  useEffect(
    () =>
      subscribeFavorites((s) => {
        setSaved(s.ids.has(promo.id));
        setAuth(s.authenticated);
        setBusy(s.loading);
      }),
    [promo.id],
  );
  async function toggle() {
    if (!demo && !auth) {
      window.dispatchEvent(new Event('promosapp:login-favorite'));
      return;
    }
    setBusy(true);
    if (!(await toggleFavorite(promo))) window.dispatchEvent(new Event('promosapp:favorite-error'));
    setBusy(false);
  }
  return (
    <button
      type="button"
      disabled={busy}
      className={'icon-btn ' + (saved ? 'text-action' : 'text-ink')}
      aria-label={(saved ? 'Quitar de' : 'Agregar a') + ' favoritos: ' + promo.title}
      aria-pressed={saved}
      onClick={toggle}
    >
      {saved ? <span className="text-[23px] leading-none">♥</span> : <Icon name="heart" size={19} />}
    </button>
  );
}
