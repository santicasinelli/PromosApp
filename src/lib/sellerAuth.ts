import type { SupabaseClient } from '@supabase/supabase-js';

export interface SellerRecord {
  id: string;
  owner_id: string;
  business_name: string;
  city: string | null;
  online: boolean;
  is_pro: boolean;
  pro_active_until: string | null;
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
    .select('id, id_vendedor, nombre, online, direccion:direccion ( ciudad:ciudad ( nombre ) )')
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

  const direccion = (comercio as any).direccion;
  const city = direccion?.ciudad?.nombre ?? null;

  return {
    id: comercio.id,
    owner_id: comercio.id_vendedor,
    business_name: comercio.nombre,
    city,
    online: comercio.online,
    is_pro: !!activeSub,
    pro_active_until: activeSub?.fin ?? null,
  };
}
