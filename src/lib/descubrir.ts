import type { PromoCardData } from './promos';
export type Modo = 'vos' | 'cerca' | 'hoy';
export type Publicacion = PromoCardData & {
  categoria?: string;
  sucursal?: string;
  banco?: string;
  verificado?: boolean;
  gustada?: boolean;
  filtros?: string[];
  preferida?: boolean;
  afinidad?: number;
  conocido?: boolean;
  reciente?: boolean;
};
export type Cursor = { k: number; id: string };
export type Pagina = { items: Publicacion[]; cursor: Cursor | null; ausente?: boolean };
export const modos = { vos: 'Para vos', cerca: 'Cerca tuyo', hoy: 'Terminan hoy' } as const;
export function dia(t: number) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' }).format(t);
}
export function score(p: Publicacion, now: number) {
  const hora = Number(
    new Intl.DateTimeFormat('es-AR', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: 'America/Argentina/Buenos_Aires',
    }).format(now),
  );
  const texto = (p.categoria + ' ' + p.title).toLowerCase();
  const comida = /comida|gastron|almuerzo|pizza|hamburguesa/.test(texto);
  const oportuno =
    (comida && ((hora >= 11 && hora <= 14) || hora >= 19)) ||
    (/caf[eé]|desayuno|merienda/.test(texto) && ((hora >= 6 && hora <= 10) || (hora >= 15 && hora <= 18))) ||
    (/salida|cine|cerveza|bar\b/.test(texto) && hora >= 18);
  const hoy = p.vence && dia(Date.parse(p.vence) - 1) === dia(now);
  return (
    Math.min(25, p.afinidad || 0) +
    (p.preferida ? 14 : 0) +
    (p.banco ? 8 : 0) +
    (oportuno ? 7 : 0) +
    (hoy ? 6 : 0) +
    (p.conocido ? 0 : 5) -
    (p.reciente ? 32 : 0) +
    (p.distance_m != null ? Math.max(0, 10 - p.distance_m / 500) : 0)
  );
}
// El cursor sigue el orden estable de SQL. Cada lote conserva todas sus ofertas.
export function ordenar(
  items: Publicacion[],
  modo: Modo,
  foco?: string | null,
  anterior?: string,
  now = Date.now(),
) {
  const list = items.map((p) => ({ p, valor: score(p, now) }));
  if (modo === 'vos') list.sort((a, b) => b.valor - a.valor);
  const result: Publicacion[] = [];
  while (list.length) {
    const last = result.at(-1);
    const i = !last && foco ? list.findIndex(({ p }) => p.id === foco) : -1;
    const distinto =
      modo === 'cerca'
        ? 0
        : list.findIndex(({ p }) => p.seller.id !== (last?.seller.id ?? anterior) && p.title !== last?.title);
    result.push(list.splice(i >= 0 ? i : Math.max(0, distinto), 1)[0].p);
  }
  return result;
}
export function distancia(n?: number) {
  return n == null
    ? ''
    : n < 1000
      ? Math.round(n) + ' m'
      : (n / 1000).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' km';
}
export function mediosDePago(p: Publicacion) {
  const pagos = [];
  if (p.filtros?.includes('enefectivo')) pagos.push('Efectivo');
  if (p.filtros?.includes('contarjeta')) pagos.push('Tarjeta');
  return pagos.join(' · ');
}
export function ubicacion(p: Publicacion) {
  const s = p.seller;
  return s.online
    ? ''
    : 'https://www.google.com/maps/dir/?api=1&destination=' +
        encodeURIComponent(
          [p.sucursal || s.address || s.business_name, s.city, 'Argentina'].filter(Boolean).join(', '),
        );
}
