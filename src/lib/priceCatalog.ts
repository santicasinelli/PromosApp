import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseServiceClient } from './supabaseServer';
import {
  DEFAULT_CATALOG,
  DURATION_BY_DAYS,
  DURATIONS,
  type Duration,
  type PriceCatalog,
} from './pricing';

/**
 * Los precios de publicación y de los adicionales viven en la base:
 * `plan_publicacion.precio_por_dia` y `adicional.precio_por_dia`. Todo el
 * cálculo del checkout usa este catálogo, así el total que paga el vendedor es
 * exactamente `precio_por_dia × días` sin importarle que el plan sea más largo.
 *
 * `adicional` tiene RLS habilitado sin políticas, así que la lectura va siempre
 * con el cliente service-role (solo datos públicos de precios).
 */

const CACHE_TTL_MS = 60_000;

let cache: { at: number; catalog: PriceCatalog } | null = null;

export class PriceCatalogError extends Error {}

export function clearPriceCatalogCache() {
  cache = null;
}

/** `plan_publicacion.id` indexado por `duracion_dias`. Para `promo_publicacion`. */
export async function loadPublicationPlanIds(
  client?: SupabaseClient,
): Promise<Map<number, string>> {
  const supabase = client ?? getSupabaseServiceClient();

  const { data, error } = await supabase
    .from('plan_publicacion')
    .select('id, duracion_dias')
    .eq('activo', true);

  if (error) {
    throw new PriceCatalogError(`No se pudo leer plan_publicacion: ${error.message}`);
  }

  const byDays = new Map<number, string>();
  for (const row of data ?? []) {
    byDays.set(Number(row.duracion_dias), row.id as string);
  }
  return byDays;
}

/** `adicional.id` indexado por nombre normalizado. Para `orden_item.id_adicional`. */
export async function loadAdditionalIds(client?: SupabaseClient): Promise<Map<string, string>> {
  const supabase = client ?? getSupabaseServiceClient();

  const { data, error } = await supabase.from('adicional').select('id, nombre').eq('activo', true);

  if (error) {
    throw new PriceCatalogError(`No se pudo leer adicional: ${error.message}`);
  }

  const byName = new Map<string, string>();
  for (const row of data ?? []) {
    byName.set(String(row.nombre).trim().toLowerCase(), row.id as string);
  }
  return byName;
}

export async function loadPriceCatalog(options?: {
  client?: SupabaseClient;
  force?: boolean;
}): Promise<PriceCatalog> {
  if (!options?.force && cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.catalog;
  }

  const supabase = options?.client ?? getSupabaseServiceClient();

  const [{ data: planes, error: planesError }, { data: adicionales, error: adicError }] =
    await Promise.all([
      supabase
        .from('plan_publicacion')
        .select('duracion_dias, precio_por_dia')
        .eq('activo', true),
      supabase.from('adicional').select('nombre, precio_por_dia').eq('activo', true),
    ]);

  if (planesError) {
    throw new PriceCatalogError(`No se pudo leer plan_publicacion: ${planesError.message}`);
  }
  if (adicError) {
    throw new PriceCatalogError(`No se pudo leer adicional: ${adicError.message}`);
  }

  const plan_daily = {} as Record<Duration, number>;
  for (const row of planes ?? []) {
    const duration = DURATION_BY_DAYS[Number(row.duracion_dias)];
    if (!duration) continue;
    plan_daily[duration] = Number(row.precio_por_dia);
  }

  const faltantes = DURATIONS.filter((d) => plan_daily[d] === undefined);
  if (faltantes.length > 0) {
    throw new PriceCatalogError(
      `plan_publicacion no tiene precio por día para: ${faltantes.join(', ')}`,
    );
  }

  const porNombre = new Map(
    (adicionales ?? []).map((a: any) => [String(a.nombre).trim().toLowerCase(), Number(a.precio_por_dia)]),
  );

    const catalog: PriceCatalog = {
      plan_daily,
      destacar_daily: porNombre.get('destacar') ?? DEFAULT_CATALOG.destacar_daily,
      destacar_daily_pro: DEFAULT_CATALOG.destacar_daily_pro ?? Math.round((porNombre.get('destacar') ?? DEFAULT_CATALOG.destacar_daily) * 0.2),
      instagram_daily: porNombre.get('instagram') ?? DEFAULT_CATALOG.instagram_daily,
      instagram_daily_pro: DEFAULT_CATALOG.instagram_daily_pro ?? Math.round((porNombre.get('instagram') ?? DEFAULT_CATALOG.instagram_daily) * 0.2),
    };

  cache = { at: Date.now(), catalog };
  return catalog;
}