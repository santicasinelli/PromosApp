import type { APIRoute } from 'astro';
import { getOwnSeller } from '../../../lib/sellerAuth';
import { priceCart, PRO_MAX_ACTIVE_PROMOS, type CartItemInput } from '../../../lib/pricing';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);

  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return json({ error: 'No tenés un comercio registrado' }, 404);
  if (!seller.is_pro) {
    return json({ error: 'Esta acción es solo para vendedores con Plan Pro activo' }, 403);
  }

  const items: CartItemInput[] = (await request.json())?.items ?? [];
  if (items.length === 0) return json({ error: 'El carrito está vacío' }, 400);

  const pricing = priceCart(items, true);
  if (pricing.total !== 0) {
    return json({ error: 'Este carrito tiene costo (upsells). Usá /api/checkout/create-preference.' }, 400);
  }

  const { data: comercios } = await locals.supabase
    .from('comercio')
    .select('id')
    .eq('id_vendedor', seller.owner_id);
  
  const comercioIds = (comercios ?? []).map(c => c.id);

  const { count } = await locals.supabase
    .from('promo')
    .select('id', { count: 'exact', head: true })
    .in('id_comercio', comercioIds)
    .eq('estado', 'ACTIVE');

  if ((count ?? 0) + items.length > PRO_MAX_ACTIVE_PROMOS) {
    return json(
      { error: `Con Plan Pro podés tener hasta ${PRO_MAX_ACTIVE_PROMOS} promos activas al mismo tiempo.` },
      400,
    );
  }

  const now = new Date().toISOString();

  for (const item of pricing.items) {
    await locals.supabase
      .from('promo')
      .update({
        estado: 'ACTIVE',
        updated_at: now,
      })
      .eq('id', item.promo_id)
      .in('id_comercio', comercioIds);
  }

  return json({ ok: true });
};
