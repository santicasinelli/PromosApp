import type { APIRoute } from 'astro';
import { getOwnSeller } from '../../../lib/sellerAuth';
import { priceCart, PRO_PLAN_PRICE, type CartItemInput } from '../../../lib/pricing';
import { getPreferenceClient } from '../../../lib/mercadopago';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/**
 * Arma las filas de order_items desglosadas: una fila por el precio base de
 * cada promo y una fila extra por cada upsell elegido (gold / highlight_home /
 * highlight_instagram). Así el historial queda legible y el webhook no tiene
 * que parsear nada de un string compuesto.
 */
function buildOrderItemsPayload(pricing: ReturnType<typeof priceCart>) {
  const rows: { promo_id: string | null; item_type: string; unit_price: number; subtotal: number }[] = [];

  for (const item of pricing.items) {
    rows.push({
      promo_id: item.promo_id,
      item_type: `promo_${item.duration}`,
      unit_price: item.base_price,
      subtotal: item.base_price,
    });
    if (item.gold_cost > 0) {
      rows.push({ promo_id: item.promo_id, item_type: 'gold', unit_price: item.gold_cost, subtotal: item.gold_cost });
    }
    if (item.home_cost > 0) {
      rows.push({
        promo_id: item.promo_id,
        item_type: 'highlight_home',
        unit_price: item.home_cost,
        subtotal: item.home_cost,
      });
    }
    if (item.instagram_cost > 0) {
      rows.push({
        promo_id: item.promo_id,
        item_type: 'highlight_instagram',
        unit_price: item.instagram_cost,
        subtotal: item.instagram_cost,
      });
    }
  }

  if (pricing.discount > 0) {
    rows.push({ promo_id: null, item_type: 'discount', unit_price: -pricing.discount, subtotal: -pricing.discount });
  }

  return rows;
}

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);

  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return json({ error: 'No tenés un comercio registrado' }, 404);

  const body = await request.json();
  const type: 'promos' | 'subscription' = body.type;

  let total = 0;
  let orderItemsPayload: ReturnType<typeof buildOrderItemsPayload> = [];
  let mpTitle = '';

  if (type === 'subscription') {
    total = PRO_PLAN_PRICE;
    orderItemsPayload = [
      { promo_id: null, item_type: 'pro_subscription', unit_price: total, subtotal: total },
    ];
    mpTitle = 'PromosApp — Plan Pro (mensual)';
  } else {
    const items: CartItemInput[] = body.items ?? [];
    if (items.length === 0) return json({ error: 'El carrito está vacío' }, 400);

    // Obtener comercios del vendedor
    const { data: comercios } = await locals.supabase
      .from('comercio')
      .select('id')
      .eq('id_vendedor', seller.owner_id);
    
    const comercioIds = (comercios ?? []).map(c => c.id);

    // Verificar que todas las promos del carrito pertenezcan a comercios del vendedor
    const { data: ownPromos } = await locals.supabase
      .from('promo')
      .select('id')
      .in('id_comercio', comercioIds)
      .in('id', items.map((i) => i.promo_id));
    
    const ownIds = new Set((ownPromos ?? []).map((p: any) => p.id));
    if (items.some((i) => !ownIds.has(i.promo_id))) {
      return json({ error: 'Alguna promo del carrito no te pertenece' }, 403);
    }

    const pricing = priceCart(items, seller.is_pro);
    total = pricing.total;
    orderItemsPayload = buildOrderItemsPayload(pricing);
    mpTitle =
      items.length > 1 ? `PromosApp — ${items.length} publicaciones` : 'PromosApp — Publicación de promo';
  }

  if (total <= 0) {
    return json(
      { error: 'El total es $0. Con Plan Pro y sin upsells, usá /api/checkout/activate-free en vez de esto.' },
      400,
    );
  }

  const subtotal = orderItemsPayload
    .filter(it => it.item_type.startsWith('promo_') || it.item_type === 'gold' || it.item_type === 'highlight_home' || it.item_type === 'highlight_instagram')
    .reduce((acc, it) => acc + it.subtotal, 0);
  
  const descuento = orderItemsPayload
    .filter(it => it.item_type === 'discount')
    .reduce((acc, it) => acc + Math.abs(it.subtotal), 0);

  const { data: order, error: orderError } = await locals.supabase
    .from('orden')
    .insert({ 
      id_vendedor: seller.owner_id, 
      estado: 'PENDING', 
      subtotal,
      descuento,
      total 
    })
    .select()
    .single();
  if (orderError) return json({ error: orderError.message }, 500);

  await locals.supabase
    .from('orden_item')
    .insert(orderItemsPayload.map((it) => ({ id_orden: order.id, cantidad: 1, precio_unitario: it.unit_price, subtotal: it.subtotal, id_promo: it.promo_id, descripcion: it.item_type })));

  const siteUrl = import.meta.env.PUBLIC_SITE_URL || new URL(request.url).origin;
  const isProduction = import.meta.env.PROD;

  const back_urls = {
    success: `${siteUrl}/checkout/resultado?estado=success&order=${order.id}`,
    failure: `${siteUrl}/checkout/resultado?estado=failure&order=${order.id}`,
    pending: `${siteUrl}/checkout/resultado?estado=pending&order=${order.id}`,
  };

  try {
    const preference = await getPreferenceClient().create({
      body: {
        items: [{ id: order.id, title: mpTitle, quantity: 1, unit_price: total, currency_id: 'ARS' }],
        external_reference: order.id,
        back_urls,
        ...(isProduction && { auto_return: 'approved' }),
        notification_url: `${siteUrl}/api/checkout/webhook`,
      },
    });

    return json({ init_point: preference.init_point, order_id: order.id });
  } catch (err: any) {
    return json({ error: err.message ?? 'Error creando la preferencia de pago en Mercado Pago' }, 500);
  }
};
