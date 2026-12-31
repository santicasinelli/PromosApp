import type { APIRoute } from 'astro';
import { mapEmbeddedPromo, type EmbeddedPromoRow } from '../../../lib/promos';
import { COMERCIO_DIRECCIONES_SELECT } from '../../../lib/commerceAddresses';
import { publicCacheHeaders } from '../../../lib/cache';

/**
 * Devuelve una promo activa por id como PromoCardData, para poder abrir el
 * detalle desde un link compartido (/?promo=<id>) aunque el visitante todavía
 * no tenga ciudad o esté mirando otra ciudad. Misma consulta/mapeo que usan la
 * Home y el perfil del comercio.
 */
export const GET: APIRoute = async ({ params, locals }) => {
  const id = params.id;
  if (!id) {
    return new Response(JSON.stringify({ error: 'Falta id de promo' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { data: row, error } = await locals.supabase
    .from('promo')
    .select(`
      id, nombre, descripcion, precio, precio_anterior, exclusiva, oferta_personalizada,
      dias_modo, dias_semana, dias_fechas,
      oferta:oferta ( nombre ),
      comercio:comercio ( id, nombre, online, logo_path, direcciones:comercio_direccion ( ${COMERCIO_DIRECCIONES_SELECT} ) ),
      promo_imagen ( path, orden ),
      promo_publicacion!inner ( destacar, publicar_instagram, estado, inicio, fin )
    `)
    .eq('id', id)
    .in('estado', ['PUBLISHED', 'ACTIVE'])
    .in('promo_publicacion.estado', ['ACTIVE', 'CONFIRMED'])
    .maybeSingle();

  if (error || !row) {
    return new Response(JSON.stringify({ error: 'Promo no encontrada' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const promo = mapEmbeddedPromo(row as unknown as EmbeddedPromoRow, locals.supabase);
  return new Response(JSON.stringify(promo), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      ...publicCacheHeaders(),
    },
  });
};
