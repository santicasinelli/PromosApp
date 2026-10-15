import type { APIRoute } from 'astro';
import { NO_CACHE_HEADERS } from '../../../lib/cache';
import { getSellerComercioIds } from '../../../lib/sellerAuth';
import { CUPO_DIARIO_DEFAULT, CUPO_INSTAGRAM_SIN_TOPE, findOcupacionComercio } from '../../../lib/cupos';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
  });

function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}

/**
 * Disponibilidad del cupo diario de "Destacar en Inicio" para las fechas
 * pedidas, más los días que el propio comercio ya tiene tomados (1 destacada /
 * 1 Instagram por día). La UI lo usa para agrisar los días sin lugar.
 *
 * Instagram no tiene tope diario global (migración 20261015400000), así que se
 * informa `CUPO_INSTAGRAM_SIN_TOPE`: esos días solo se agrisan por el tope por
 * comercio.
 *
 * La reserva real vive en `reservar_cupos_publicacion` (service_role) y se
 * valida al publicar; acá solo se consulta la tabla `cupo_promocion_dia` vía
 * `consultar_cupos_publicacion`. Esa función trabaja con fechas locales
 * (`America/Argentina/Buenos_Aires`), por eso se le pasan los timestamps con
 * offset -03:00 y el fin es el día siguiente al máximo.
 */
export const GET: APIRoute = async ({ locals, url }) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);

  const pedidas = [
    ...new Set(
      (url.searchParams.get('fechas') ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f)),
    ),
  ].sort();

  if (pedidas.length === 0) return json({ cupos: {} });
  if (pedidas.length > 62) return json({ error: 'Demasiadas fechas' }, 400);

  const min = pedidas[0];
  const max = pedidas[pedidas.length - 1];

  const { data, error } = await locals.supabase.rpc('consultar_cupos_publicacion', {
    p_inicio: `${min}T12:00:00-03:00`,
    p_fin: `${addDays(max, 1)}T12:00:00-03:00`,
  });
  if (error) return json({ error: error.message }, 500);

  // Fechas sin fila en `cupo_promocion_dia` no tienen reservas: cupo completo.
  const cupos: Record<
    string,
    { destacadas: number; instagram: number; destacar_promos: string[]; instagram_promos: string[] }
  > = {};
  for (const f of pedidas) {
    cupos[f] = {
      destacadas: CUPO_DIARIO_DEFAULT,
      instagram: CUPO_INSTAGRAM_SIN_TOPE,
      destacar_promos: [],
      instagram_promos: [],
    };
  }

  const queridas = new Set(pedidas);
  for (const row of (data ?? []) as any[]) {
    const key = String(row.fecha);
    if (!queridas.has(key)) continue;
    cupos[key].destacadas = Number(row.destacadas_disponibles ?? 0);
  }

  // Días que el propio comercio ya tiene tomados: la UI los grisa por la regla
  // "1 destacada / 1 Instagram por comercio y día".
  const comercioIds = await getSellerComercioIds(locals.supabase, locals.user.id);
  const ocupacion = await findOcupacionComercio(locals.supabase, comercioIds, pedidas);
  for (const f of pedidas) {
    cupos[f].destacar_promos = ocupacion.destacar[f] ?? [];
    cupos[f].instagram_promos = ocupacion.instagram[f] ?? [];
  }

  return json({ cupos });
};
