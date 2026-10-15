import type { SupabaseClient } from '@supabase/supabase-js';

/** Cupo diario por defecto cuando la fecha no tiene fila en `cupo_promocion_dia`. */
export const CUPO_DIARIO_DEFAULT = 10;

/** Un adicional pedido para un conjunto de días (Destacar o Instagram). */
export interface CupoSolicitud {
  fechas: string[];
  destacar: boolean;
  publicar_instagram: boolean;
}

export interface CupoConflicto {
  fecha: string;
  destacar: boolean;
  publicar_instagram: boolean;
  destacadas_disponibles: number;
  instagram_disponibles: number;
}

/**
 * Primer día (ordenado) en el que lo pedido supera el cupo disponible.
 *
 * Suma los pedidos de todas las solicitudes por fecha, para que dos promos del
 * mismo carrito que destacan el mismo día cuenten juntas. Devuelve `null` si
 * todo entra. La validación definitiva la hace el trigger de la base; esto
 * sirve para avisar antes de cobrar/publicar.
 */
export async function findCupoConflict(
  supabase: SupabaseClient,
  solicitudes: CupoSolicitud[],
): Promise<CupoConflicto | null> {
  const pedidos = new Map<string, { destacadas: number; instagram: number }>();

  for (const solicitud of solicitudes) {
    for (const fecha of new Set(solicitud.fechas)) {
      const acc = pedidos.get(fecha) ?? { destacadas: 0, instagram: 0 };
      if (solicitud.destacar) acc.destacadas += 1;
      if (solicitud.publicar_instagram) acc.instagram += 1;
      pedidos.set(fecha, acc);
    }
  }

  const fechas = [...pedidos.keys()].sort();
  if (fechas.length === 0) return null;

  const { data, error } = await supabase
    .from('cupo_promocion_dia')
    .select('fecha, destacadas_totales, destacadas_usadas, instagram_totales, instagram_usadas')
    .in('fecha', fechas);
  if (error) throw new Error(error.message);

  const cupo = new Map((data ?? []).map((c: any) => [String(c.fecha), c]));

  for (const fecha of fechas) {
    const pedido = pedidos.get(fecha)!;
    const fila: any = cupo.get(fecha);
    const destacadasDisponibles = Math.max(
      Number(fila?.destacadas_totales ?? CUPO_DIARIO_DEFAULT) - Number(fila?.destacadas_usadas ?? 0),
      0,
    );
    const instagramDisponibles = Math.max(
      Number(fila?.instagram_totales ?? CUPO_DIARIO_DEFAULT) - Number(fila?.instagram_usadas ?? 0),
      0,
    );

    const destacar = pedido.destacadas > destacadasDisponibles;
    const instagram = pedido.instagram > instagramDisponibles;
    if (destacar || instagram) {
      return {
        fecha,
        destacar,
        publicar_instagram: instagram,
        destacadas_disponibles: destacadasDisponibles,
        instagram_disponibles: instagramDisponibles,
      };
    }
  }

  return null;
}

export function cupoLimitMessage(conflicto: CupoConflicto): string {
  const [, mes, dia] = conflicto.fecha.split('-');
  const fecha = `${dia}/${mes}`;
  const conceptos: string[] = [];
  if (conflicto.destacar) conceptos.push('Destacar en Inicio');
  if (conflicto.publicar_instagram) conceptos.push('Publicar en Instagram');
  return `No queda cupo para ${conceptos.join(' ni ')} el ${fecha}. Elegí otro día.`;
}

/** Un adicional pedido, ahora con el comercio dueño de la promo. */
export interface ComercioSolicitud {
  id_promo: string;
  id_comercio: string;
  destacar_fechas: string[];
  instagram_fechas: string[];
}

export interface ComercioConflicto {
  fecha: string;
  destacar: boolean;
  publicar_instagram: boolean;
}

function normalizarFechas(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return valor.map((f) => String(f).slice(0, 10)).filter(Boolean);
}

/** Días que ocupan cupo: los específicos del adicional, o todos si no hay. */
function fechasEfectivas(especificas: unknown, todas: unknown): string[] {
  const esp = normalizarFechas(especificas);
  return esp.length > 0 ? esp : normalizarFechas(todas);
}

/**
 * Un comercio no puede tener 2 promos destacadas en Inicio el mismo día, ni 2
 * para publicar en Instagram el mismo día.
 *
 * Mira dos cosas: choques dentro del mismo carrito (dos promos distintas del
 * mismo comercio pidiendo el mismo día) y choques contra publicaciones ya
 * activas (`ACTIVE`/`CONFIRMED`) de otras promos del mismo comercio. La
 * validación definitiva la hace el trigger de `promo_publicacion`; esto sirve
 * para avisar y no cobrar de más.
 *
 * Devuelve el primer día en conflicto, o `null` si no hay ninguno.
 */
export async function findComercioConflict(
  supabase: SupabaseClient,
  solicitudes: ComercioSolicitud[],
): Promise<ComercioConflicto | null> {
  // Agrupamos por promo para que una misma promo repetida en el carrito no
  // cuente dos veces.
  const porPromo = new Map<string, { id_comercio: string; d: Set<string>; i: Set<string> }>();
  for (const s of solicitudes) {
    if (!s?.id_comercio) continue;
    const acc =
      porPromo.get(s.id_promo) ?? { id_comercio: s.id_comercio, d: new Set<string>(), i: new Set<string>() };
    for (const f of normalizarFechas(s.destacar_fechas)) acc.d.add(f);
    for (const f of normalizarFechas(s.instagram_fechas)) acc.i.add(f);
    porPromo.set(s.id_promo, acc);
  }
  if (porPromo.size === 0) return null;

  // 1) Choque dentro del mismo carrito: dos promos distintas del mismo comercio
  //    destacando (o publicando en Instagram) el mismo día.
  const cuenta = new Map<string, number>();
  for (const acc of porPromo.values()) {
    for (const fecha of acc.d) {
      const k = `${acc.id_comercio}|D|${fecha}`;
      const n = (cuenta.get(k) ?? 0) + 1;
      if (n > 1) return { fecha, destacar: true, publicar_instagram: false };
      cuenta.set(k, n);
    }
    for (const fecha of acc.i) {
      const k = `${acc.id_comercio}|I|${fecha}`;
      const n = (cuenta.get(k) ?? 0) + 1;
      if (n > 1) return { fecha, destacar: false, publicar_instagram: true };
      cuenta.set(k, n);
    }
  }

  // 2) Choque con publicaciones ya activas de otras promos del mismo comercio.
  const comercioIds = [...new Set([...porPromo.values()].map((a) => a.id_comercio))];
  const { data: promos, error: promosError } = await supabase
    .from('promo')
    .select('id, id_comercio')
    .in('id_comercio', comercioIds);
  if (promosError) throw new Error(promosError.message);
  if (!promos || promos.length === 0) return null;

  const comercioDePromo = new Map<string, string>(
    (promos as any[]).map((p) => [String(p.id), String(p.id_comercio)]),
  );

  const { data: pubs, error: pubsError } = await supabase
    .from('promo_publicacion')
    .select('id_promo, destacar, publicar_instagram, destacar_fechas, instagram_fechas, fechas, estado')
    .in('id_promo', (promos as any[]).map((p) => String(p.id)))
    .in('estado', ['ACTIVE', 'CONFIRMED']);
  if (pubsError) throw new Error(pubsError.message);

  const pubsPorComercio = new Map<string, any[]>();
  for (const pub of (pubs ?? []) as any[]) {
    const comercio = comercioDePromo.get(String(pub.id_promo));
    if (!comercio) continue;
    const arr = pubsPorComercio.get(comercio) ?? [];
    arr.push(pub);
    pubsPorComercio.set(comercio, arr);
  }

  for (const [idPromo, acc] of porPromo) {
    const activas = pubsPorComercio.get(acc.id_comercio);
    if (!activas) continue;
    for (const pub of activas) {
      if (String(pub.id_promo) === idPromo) continue; // la propia promo no choca consigo misma
      if (pub.destacar) {
        const ocupadas = new Set(fechasEfectivas(pub.destacar_fechas, pub.fechas));
        for (const fecha of acc.d) {
          if (ocupadas.has(fecha)) return { fecha, destacar: true, publicar_instagram: false };
        }
      }
      if (pub.publicar_instagram) {
        const ocupadas = new Set(fechasEfectivas(pub.instagram_fechas, pub.fechas));
        for (const fecha of acc.i) {
          if (ocupadas.has(fecha)) return { fecha, destacar: false, publicar_instagram: true };
        }
      }
    }
  }

  return null;
}

export function comercioConflictMessage(conflicto: ComercioConflicto): string {
  const [, mes, dia] = conflicto.fecha.split('-');
  const fecha = `${dia}/${mes}`;
  const concepto = conflicto.destacar ? 'destacar en Inicio' : 'publicar en Instagram';
  return `Tu comercio ya tiene una promo para ${concepto} el ${fecha}. Solo se permite una por día: elegí otro día o desmarcá ese adicional.`;
}

export interface OcupacionComercio {
  /** fecha -> ids de promos del comercio que ya destacan ese día */
  destacar: Record<string, string[]>;
  /** fecha -> ids de promos del comercio que ya publican en Instagram ese día */
  instagram: Record<string, string[]>;
}

/**
 * Promos del comercio que ya ocupan cada fecha con Destacar / Instagram (estado
 * `ACTIVE`/`CONFIRMED`). La UI lo usa para grisar los días que el propio
 * comercio ya tiene tomados, además del cupo global. Solo devuelve las fechas
 * pedidas. La validación real la hace el trigger.
 */
export async function findOcupacionComercio(
  supabase: SupabaseClient,
  comercioIds: string[],
  fechas: string[],
): Promise<OcupacionComercio> {
  const destacar: Record<string, string[]> = {};
  const instagram: Record<string, string[]> = {};
  if (comercioIds.length === 0 || fechas.length === 0) return { destacar, instagram };

  const pedidas = new Set(fechas.map((f) => String(f).slice(0, 10)));

  const { data: promos, error: promosError } = await supabase
    .from('promo')
    .select('id')
    .in('id_comercio', comercioIds);
  if (promosError) throw new Error(promosError.message);

  const promoIds = (promos ?? []).map((p: any) => String(p.id));
  if (promoIds.length === 0) return { destacar, instagram };

  const { data: pubs, error: pubsError } = await supabase
    .from('promo_publicacion')
    .select('id_promo, destacar, publicar_instagram, destacar_fechas, instagram_fechas, fechas, estado')
    .in('id_promo', promoIds)
    .in('estado', ['ACTIVE', 'CONFIRMED']);
  if (pubsError) throw new Error(pubsError.message);

  for (const pub of (pubs ?? []) as any[]) {
    const idPromo = String(pub.id_promo);
    if (pub.destacar) {
      for (const f of fechasEfectivas(pub.destacar_fechas, pub.fechas)) {
        if (pedidas.has(f)) (destacar[f] ??= []).push(idPromo);
      }
    }
    if (pub.publicar_instagram) {
      for (const f of fechasEfectivas(pub.instagram_fechas, pub.fechas)) {
        if (pedidas.has(f)) (instagram[f] ??= []).push(idPromo);
      }
    }
  }

  return { destacar, instagram };
}
