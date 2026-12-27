/**
 * Íconos de línea por categoría (mismo estilo: viewBox 24, trazo 1.75,
 * puntas y uniones redondeadas). Se comparten entre la Home
 * (`CategoryIcon.astro`), los filtros del mapa y los pines de Leaflet, así
 * todas las pantallas muestran el mismo ícono para cada categoría.
 */
export const CATEGORY_ICON_PATHS: Record<string, string> = {
  utensils: `
    <path d="M3 2v7c0 1.1.9 2 2 2h1a2 2 0 0 0 2-2V2" />
    <path d="M7 2v20" />
    <path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
  `,
  coffee: `
    <path d="M10 2v2" />
    <path d="M14 2v2" />
    <path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1" />
    <path d="M6 2v2" />
  `,
  cart: `
    <circle cx="8" cy="21" r="1" />
    <circle cx="19" cy="21" r="1" />
    <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
  `,
  plug: `
    <path d="M12 22v-5" />
    <path d="M9 8V2" />
    <path d="M15 8V2" />
    <path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" />
  `,
  shirt: `
    <path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z" />
  `,
  sparkles: `
    <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
    <path d="M5 3v4" />
    <path d="M19 17v4" />
    <path d="M3 5h4" />
    <path d="M17 19h4" />
  `,
  dumbbell: `
    <path d="m6.5 6.5 11 11" />
    <path d="m21 21-1-1" />
    <path d="m3 3 1 1" />
    <path d="m18 22 4-4" />
    <path d="m2 6 4-4" />
    <path d="m3 10 7-7" />
    <path d="m14 21 7-7" />
  `,
  house: `
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <polyline points="9 22 9 12 15 12 15 22" />
  `,
  ticket: `
    <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
    <path d="M13 5v2" />
    <path d="M13 17v2" />
    <path d="M13 11v2" />
  `,
  car: `
    <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
    <circle cx="7" cy="17" r="2" />
    <path d="M9 17h6" />
    <circle cx="17" cy="17" r="2" />
  `,
  grid: `
    <rect width="7" height="7" x="3" y="3" rx="1" />
    <rect width="7" height="7" x="14" y="3" rx="1" />
    <rect width="7" height="7" x="14" y="14" rx="1" />
    <rect width="7" height="7" x="3" y="14" rx="1" />
  `,
  tag: `
    <rect x="8" y="15" width="8" height="7" rx="1" />
    <path d="M9.5 15v-5l4.5-6v11" />
  `,
  todos: `
    <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" />
    <circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />
  `,
};

const normalizar = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const reglas: [RegExp, string][] = [
  [/^todos\b/, 'todos'],
  [/resto|bar\b|gastronom/, 'utensils'],
  [/cafe|helad/, 'coffee'],
  [/almacen|super|mercado/, 'cart'],
  [/electro/, 'plug'],
  [/indumentaria|ropa|moda/, 'shirt'],
  [/belleza|estetica|cosmetic/, 'sparkles'],
  [/deporte|gimnasio|fitness/, 'dumbbell'],
  [/hogar|deco|mueble/, 'house'],
  [/entretenimiento|ocio|cine|teatro/, 'ticket'],
  [/movilidad|transporte|auto|vehiculo/, 'car'],
  [/otros|varios|miscelane/, 'grid'],
];

/** Clave del ícono (`utensils`, `coffee`, …) según el nombre de la categoría. */
export function getCategoryIconKey(name: string): string {
  const clave = normalizar(name || '');
  return reglas.find(([regex]) => regex.test(clave))?.[1] ?? 'tag';
}

/** Contenido SVG interno (paths, circles, etc.) del ícono de la categoría. */
export function getCategoryIconPath(name: string): string {
  return CATEGORY_ICON_PATHS[getCategoryIconKey(name)];
}

/**
 * SVG completo como string, para lugares que arman HTML a mano (pines de
 * Leaflet). Usa `currentColor` si no se pasa color.
 */
export function categoryIconSvg(
  name: string,
  { size = 24, strokeWidth = 1.75, color = 'currentColor' }: { size?: number; strokeWidth?: number; color?: string } = {},
): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${getCategoryIconPath(name)}</svg>`;
}
