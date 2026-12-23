import { formatDiasValidos, type PromoCardData } from './promos';

export function discount(p: PromoCardData) {
  const r = p.seller.campania;
  if (r?.tipo === 'cantidad' && r.lleva > r.paga && r.paga > 0)
    return Math.round((100 * (r.lleva - r.paga)) / r.lleva);
  const value =
    p.original_price && p.original_price > 0 && p.promo_price != null
      ? (100 * (p.original_price - p.promo_price)) / p.original_price
      : r?.tipo === 'porcentaje'
        ? r.valor
        : 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function badge(p: PromoCardData) {
  const r = p.seller.campania;
  if (r?.canjeable)
    return (
      (r.tipo === 'cantidad' ? r.lleva + '×' + r.paga : r.tipo === 'pesos' ? peso(r.valor) : r.valor + '%') +
      ' · QR'
    );
  return (
    p.offer_label?.trim() ||
    (r?.tipo === 'cantidad'
      ? r.lleva + '×' + r.paga
      : r?.valor
        ? r.valor + (r.tipo === 'pesos' ? ' pesos' : '%') + ' OFF'
        : discount(p)
          ? '-' + discount(p) + '%'
          : 'OFERTA')
  );
}

export function expiry(p: PromoCardData) {
  // La fecha final de campaña es inclusiva. La publicación vence al iniciar el día siguiente.
  const fin = p.seller.campania?.fin;
  return Math.min(
    p.vence ? Date.parse(p.vence) - 1 : Infinity,
    fin ? Date.parse(fin + 'T23:59:59-03:00') : Infinity,
  );
}
export function validity(p: PromoCardData) {
  const t = expiry(p);
  if (!Number.isFinite(t)) return formatDiasValidos(p.dias_validos);
  const zone = { timeZone: 'America/Argentina/Buenos_Aires' };
  const day = new Intl.DateTimeFormat('es-AR', zone);
  if (day.format(t) === day.format(Date.now())) return 'Válida hasta hoy';
  return (
    'Hasta el ' + new Intl.DateTimeFormat('es-AR', { ...zone, day: 'numeric', month: 'short' }).format(t)
  );
}
export const peso = (n: number) =>
  '$' +
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
