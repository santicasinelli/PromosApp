import { getOwnSeller } from '../../../lib/sellerAuth';
import type { CartItemInput } from '../../../lib/pricing';
import { getSupabaseServiceClient } from '../../../lib/supabaseServer';

import { validarCarrito, calendarioValido } from '../../../lib/controlVenta';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

export const POST = async ({ request, locals }: any) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);
  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return json({ error: 'No tenés un comercio registrado' }, 404);
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    return json({ error: 'Se espera JSON' }, 400);
  const items: CartItemInput[] = (await request.json())?.items ?? [];
  if (!calendarioValido(items)) return json({ error: 'Revisá las fechas y la duración del carrito' }, 400);

  for (const item of items) {
    const allDates = item.blocks.flatMap((b) => b.dates);
    if (allDates.length === 0) {
      return json({ error: `La promo ${item.promo_id} no tiene días de publicación seleccionados.` }, 400);
    }
  }

  const comercioIds = [seller.id];
  // La categoría es obligatoria: sin ella la promo no aparece en el mapa
  // (map_promos hace INNER JOIN con categoria). Se valida acá, antes de publicar.
  const { data: cartPromos } = await locals.supabase
    .from('promo')
    .select(
      'id, revision, campania,aprobada,bloqueada,precio,precio_anterior,id_categoria, id_comercio, promo_imagen ( path )',
    )
    .in('id_comercio', comercioIds)
    .in(
      'id',
      items.map((i) => i.promo_id),
    );
  const fallo = validarCarrito(cartPromos, items);
  if (fallo) return json({ error: fallo }, 400);
  if ((cartPromos ?? []).some((p: any) => !p.id_categoria)) {
    return json({ error: 'Elegí una categoría antes de publicar la promo.' }, 400);
  }

  // La imagen también es obligatoria: es la foto de la tarjeta y del detalle.
  if ((cartPromos ?? []).some((p: any) => !(p.promo_imagen ?? []).length)) {
    return json({ error: 'Subí una imagen antes de publicar la promo.' }, 400);
  }
  const { error } = await getSupabaseServiceClient().rpc('ah_publicar', {
    actor: locals.user.id,
    tienda: seller.id,
    items: items.map((item) => ({
      id: item.promo_id,
      revision: cartPromos.find((p: any) => p.id === item.promo_id).revision,
      fechas: item.blocks.flatMap((b) => b.dates),
    })),
  });
  return error
    ? json({ error: error.code === 'P0001' ? error.message : 'No se pudo publicar' }, 409)
    : json({ ok: true });
};
