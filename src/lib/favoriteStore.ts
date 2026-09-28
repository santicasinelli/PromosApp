import type { PromoCardData } from './promos';

export interface FavoriteState {
  loading: boolean;
  authenticated: boolean;
  ids: Set<string>;
  favorites: PromoCardData[];
}

type Listener = (state: FavoriteState) => void;

let state: FavoriteState = { loading: true, authenticated: false, ids: new Set(), favorites: [] };
let loaded = false;
const listeners = new Set<Listener>();

function notify() {
  for (const cb of listeners) cb(state);
}

async function loadFavorites() {
  try {
    const res = await fetch('/api/favorites');
    const data = await res.json();
    const favorites: PromoCardData[] = Array.isArray(data.favorites) ? data.favorites : [];
    state = {
      loading: false,
      authenticated: data.authenticated === true,
      ids: new Set(favorites.map((f) => f.id)),
      favorites,
    };
  } catch {
    state = { ...state, loading: false };
  }
  loaded = true;
  notify();
}

/** Se suscribe al estado de favoritas. Invoca `cb` inmediatamente con el estado
 * actual (sin esperar) y dispara la carga inicial desde /api/favorites una sola
 * vez. Devuelve la función para desuscribirse. */
export function subscribeFavorites(cb: Listener): () => void {
  listeners.add(cb);
  cb(state);
  if (!loaded) void loadFavorites();
  return () => listeners.delete(cb);
}

/** Agrega o quita una promo de favoritas (requiere sesión). Devuelve false si
 * el usuario no está logueado o el request falló. */
export async function toggleFavorite(promo: PromoCardData): Promise<boolean> {
  if (!state.authenticated) return false;
  const isFav = state.ids.has(promo.id);
  try {
    const res = await fetch('/api/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ promo_id: promo.id, action: isFav ? 'remove' : 'add' }),
    });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  if (isFav) {
    state.ids.delete(promo.id);
    state.favorites = state.favorites.filter((f) => f.id !== promo.id);
  } else {
    state.ids.add(promo.id);
    state.favorites = state.favorites.filter((f) => f.id !== promo.id).concat(promo);
  }
  notify();
  return true;
}