import { useEffect, useState } from 'react';
import PromoCardReact from './PromoCardReact';
import type { PromoCardData } from '../lib/promos';

export default function FavoritesSection() {
  const [state, setState] = useState<{
    loading: boolean;
    authenticated: boolean;
    favorites: PromoCardData[];
  }>({ loading: true, authenticated: false, favorites: [] });

  useEffect(() => {
    fetch('/api/favorites')
      .then((r) => r.json())
      .then((data) => setState({ loading: false, authenticated: data.authenticated, favorites: data.favorites ?? [] }))
      .catch(() => setState({ loading: false, authenticated: false, favorites: [] }));
  }, []);

  if (state.loading) return null;

  // Flujo 3.4: "Favoritas (Oculto o pide login si no está autenticado)".
  if (!state.authenticated) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-2">
        <a href="/login" className="text-sm font-medium text-brand hover:underline">
          Iniciá sesión para ver y guardar tus favoritas →
        </a>
      </section>
    );
  }

  if (state.favorites.length === 0) return null;

  return (
    <section className="mx-auto max-w-6xl px-4 py-5">
      <h2 className="mb-3 text-lg font-semibold">Favoritas</h2>
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {state.favorites.map((p) => (
          <div key={p.id} className="w-40 shrink-0 snap-start sm:w-56">
            <PromoCardReact promo={p} />
          </div>
        ))}
      </div>
    </section>
  );
}
