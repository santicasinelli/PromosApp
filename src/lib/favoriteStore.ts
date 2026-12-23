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
export const demo = import.meta.env.DEV && import.meta.env.PUBLIC_PROMOS_DEMO === '1';
const demoKey = 'promos-demo-favoritos';
const listeners = new Set<Listener>();

function notify() {
  for (const cb of listeners) cb(state);
}

async function loadFavorites() {
  try {
    const data = demo
      ? { favorites: JSON.parse(sessionStorage.getItem(demoKey) || '[]') }
      : await (await fetch('/api/favorites')).json();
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
  notify();
}

/** Se suscribe al estado de favoritas. Invoca `cb` inmediatamente con el estado
 * actual (sin esperar) y dispara la carga inicial desde /api/favorites una sola
 * vez. Devuelve la función para desuscribirse. */
export function subscribeFavorites(cb: Listener): () => void {
  listeners.add(cb);
  cb(state);
  if (!loaded) {
    loaded = true;
    void loadFavorites();
  }
  return () => listeners.delete(cb);
}

/** Agrega o quita una promo de favoritas (requiere sesión). Devuelve false si
 * el usuario no está logueado o el request falló. */
export async function toggleFavorite(promo: PromoCardData, descubrir = false): Promise<boolean> {
  if (!demo && !state.authenticated) return false;
  const isFav = state.ids.has(promo.id);
  try {
    if (demo) {
      const next = isFav ? state.favorites.filter((p) => p.id !== promo.id) : [...state.favorites, promo];
      sessionStorage.setItem(demoKey, JSON.stringify(next));
      await loadFavorites();
      return true;
    }
    const res = await fetch('/api/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ promo_id: promo.id, descubrir, action: isFav ? 'remove' : 'add' }),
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
