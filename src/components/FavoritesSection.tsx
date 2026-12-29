import { useEffect, useState } from 'react';
import PromoCardReact from './PromoCardReact';
import type { PromoCardData } from '../lib/promos';
import { subscribeFavorites } from '../lib/favoriteStore';

export default function FavoritesSection() {
  const [state, setState] = useState<{
    loading: boolean;
    authenticated: boolean;
    favorites: PromoCardData[];
  }>({ loading: true, authenticated: false, favorites: [] });

  useEffect(() => {
    return subscribeFavorites((s) =>
      setState({ loading: s.loading, authenticated: s.authenticated, favorites: s.favorites }),
    );
  }, []);

  if (state.loading) return null;

  // Sin sesión el carrusel de favoritas no se muestra (Flujo 3.4 quedó oculto).
  if (!state.authenticated) return null;

  if (state.favorites.length === 0) return null;

  return (
    <section className="py-5">
      <div className="mx-auto max-w-6xl px-4">
        <h2 className="mb-3 text-lg font-bold uppercase tracking-wide">FAVORITAS</h2>
      </div>
      <div className="carousel-track flex snap-x gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {state.favorites.map((p) => (
          <div key={p.id} className="w-40 shrink-0 snap-start sm:w-56">
            <PromoCardReact promo={p} elevated />
          </div>
        ))}
      </div>
    </section>
  );
}
