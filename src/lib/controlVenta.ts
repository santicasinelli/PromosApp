import { validar } from './ahorro';
import { getSupabaseServiceClient } from './supabaseServer';
import { DURATION_DAYS, type CartItemInput } from './pricing';
export async function limiteComercial(pro: boolean) {
  const { data, error } = await getSupabaseServiceClient().from('ah_config').select('*').single();
  if (error) throw error;
  return Number(pro ? data.limite_pro : data.limite_inicial);
}
export function validarCarrito(rows: any[] | null, items: CartItemInput[]) {
  if (rows?.length !== items.length) return 'Carrito inválido';
  for (const i of items) {
    const p = rows.find((x) => x.id === i.promo_id);
    if (!p || p.bloqueada) return 'Promoción no disponible';
    if (p.precio_anterior != null && p.precio != null && Number(p.precio_anterior) <= Number(p.precio))
      return 'Revisá el precio promocional';
    const r = p.campania;
    if (r && validar(r)) return validar(r);
    if (r?.pro && !p.aprobada) return 'Promos Pro requiere aprobación administrativa antes del checkout';
    const dates = i.blocks.flatMap((b) => b.dates);
    if (
      i.blocks.some((b) => b.dates.length !== DURATION_DAYS[b.duration]) ||
      new Set(dates).size !== dates.length
    )
      return 'Revisá la duración de los bloques';
    if (dates.some((d) => (r?.inicio && d < r.inicio) || (r?.fin && d > r.fin)))
      return 'Las fechas quedan fuera de la vigencia';
  }
}

// El precio por día cambia con la duración. Revalidar el calendario en ambos checkouts.
export function calendarioValido(items: CartItemInput[]) {
  if (!Array.isArray(items) || !items.length) return false;
  return items.every(
    (i) =>
      i &&
      Array.isArray(i.blocks) &&
      i.blocks.length &&
      i.blocks.every((b) => {
        if (
          !b ||
          !Array.isArray(b.dates) ||
          b.dates.length !== DURATION_DAYS[b.duration] ||
          b.startDate !== b.dates[0]
        )
          return false;
        return b.dates.every((d, index) => {
          const time = Date.parse(d + 'T00:00:00Z');
          return (
            Number.isFinite(time) &&
            new Date(time).toISOString().slice(0, 10) === d &&
            time === Date.parse(b.startDate + 'T00:00:00Z') + 86400000 * index
          );
        });
      }),
  );
}
