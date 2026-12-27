/**
 * Datos de origen para la animación de expansión del detalle de una promo.
 *
 * Al tocar una card (o una fila del popup del mapa) se miden en pantalla el
 * rectángulo del elemento clickeado y el de su foto. `PromoDrawer` usa esos
 * rectángulos para arrancar la vista expandida exactamente desde ahí (efecto
 * FLIP) y volver al mismo lugar al cerrar.
 */
export interface RectLite {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface PromoOrigin {
  /** Rectángulo de la card / fila clickeada. */
  card: RectLite;
  /** Rectángulo de la foto principal, si la card tenía una. */
  img: RectLite | null;
}

function rectLite(el: Element | null): RectLite | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

/** Mide una card de promo y su imagen principal (`img[data-promo-img]`). */
export function promoOriginFromEl(card: Element | null): PromoOrigin | null {
  if (!card) return null;
  const cardRect = rectLite(card);
  if (!cardRect) return null;
  const img = card.querySelector('img[data-promo-img]');
  return { card: cardRect, img: rectLite(img) };
}
