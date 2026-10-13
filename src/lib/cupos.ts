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
