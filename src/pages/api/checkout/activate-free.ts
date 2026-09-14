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

  const { count } = await locals.supabase
    .from('promos')
    .select('id', { count: 'exact', head: true })
    .eq('seller_id', seller.id)
    .eq('status', 'active');

  if ((count ?? 0) + items.length > PRO_MAX_ACTIVE_PROMOS) {
    return json(
      { error: `Con Plan Pro podés tener hasta ${PRO_MAX_ACTIVE_PROMOS} promos activas al mismo tiempo.` },
      400,
    );
  }

  const now = new Date().toISOString();

  for (const item of pricing.items) {
    await locals.supabase
      .from('promos')
      .update({
        status: 'active',
        duration: item.duration,
        starts_at: now,
        ends_at: null, // mientras el Plan Pro esté activo, no vence por duración
        highlight_home: item.highlight_home,
        highlight_instagram: item.highlight_instagram,
        is_gold: item.is_gold,
        updated_at: now,
      })
      .eq('id', item.promo_id)
      .eq('seller_id', seller.id);
  }

  return json({ ok: true });
};
