import type { SupabaseClient } from '@supabase/supabase-js';
import { logoUrl } from './promos';
import { mapComercioDirecciones } from './commerceAddresses';

export interface SellerRecord {
  id: string;
  owner_id: string;
  business_name: string;
  city: string | null;
  online: boolean;
  is_pro: boolean;
  pro_active_until: string | null;
  logo_url: string | null;
}

/**
 * Estados de `promo` (enum `promo_estado`) que cuentan como "promo activa" para
 * el límite de promos simultáneas del plan. Los `DRAFT` no ocupan cupo y los
 * `FINISHED`/`CANCELLED` ya no están publicadas.
 */
export const ESTADOS_PROMO_ACTIVA = ['PUBLISHED', 'ACTIVE'] as const;

/**
 * Ids de todos los `comercio` del vendedor. Hoy la app soporta uno solo (ver
 * `getOwnSeller`), pero el límite se cuenta sobre todos para no cambiar el
 * criterio si mañana se admite más de uno.
 */
export async function getSellerComercioIds(
  supabase: SupabaseClient,
  ownerId: string,
): Promise<string[]> {
  const { data, error } = await supabase.from('comercio').select('id').eq('id_vendedor', ownerId);
  if (error) throw error;
  return (data ?? []).map((c: any) => c.id as string);
}

/**
 * Cuántas promos activas tiene el vendedor ahora. Es la base del límite de
 * `pricing.maxActivePromos`: `activas + a publicar` no puede pasarse.
 */
export async function countActivePromos(
  supabase: SupabaseClient,
  comercioIds: string[],
): Promise<number> {
  if (comercioIds.length === 0) return 0;
  const { count, error } = await supabase
    .from('promo')
    .select('id', { count: 'exact', head: true })
    .in('id_comercio', comercioIds)
    .in('estado', [...ESTADOS_PROMO_ACTIVA]);
  if (error) throw error;
  return count ?? 0;
}

/**
 * Un vendedor (`usuario`) puede tener varios `comercio`, pero la app hoy
 * solo soporta "un comercio por vendedor" (ver flujo de onboarding), así
 * que tomamos el primero. `is_pro` no es una columna: se deriva de tener una
 * `suscripcion` en estado ACTIVE contra un `plan` de tipo PRO (ver
 * PromosApp_base_de_datos.md, sección 11 y 21.3).
 */
export async function getOwnSeller(
  supabase: SupabaseClient,
  userId: string,
): Promise<SellerRecord | null> {
  const { data: comercio, error: comercioError } = await supabase
    .from('comercio')
    .select('id, id_vendedor, nombre, online, logo_path, direcciones:comercio_direccion ( es_principal, orden, direccion:direccion ( id, calle, nro, ciudad:ciudad ( id, nombre ) ) )')
    .eq('id_vendedor', userId)
    .order('fecha_creacion', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (comercioError) throw comercioError;
  if (!comercio) return null;

  const { data: subs, error: subsError } = await supabase
    .from('suscripcion')
    .select('fin, estado, plan:plan!inner ( tipo )')
    .eq('id_vendedor', userId)
    .eq('estado', 'ACTIVE')
    .eq('plan.tipo', 'PRO')
    .order('inicio', { ascending: false })
    .limit(1);

  if (subsError) throw subsError;

  const activeSub = (subs ?? []).find((s: any) => s.fin == null || new Date(s.fin) > new Date());

  const addresses = mapComercioDirecciones((comercio as any).direcciones);
  const city = addresses[0]?.ciudad ?? null;

  return {
    id: comercio.id,
    owner_id: comercio.id_vendedor,
    business_name: comercio.nombre,
    city,
    online: comercio.online,
    is_pro: !!activeSub,
    pro_active_until: activeSub?.fin ?? null,
    logo_url: logoUrl(supabase, (comercio as any).logo_path),
  };
}
