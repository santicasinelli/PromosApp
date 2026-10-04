import { getOwnSeller } from '../../../lib/sellerAuth';
import { priceCart, PRO_PLAN_PRICE, type CartItemInput } from '../../../lib/pricing';
import { getPreferenceClient } from '../../../lib/mercadopago';
import { loadPriceCatalog } from '../../../lib/priceCatalog';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

interface OrderItemPayload {
  promo_id: string | null;
  item_type: string;
  unit_price: number;
  subtotal: number;
  fechas: string[] | null;
  cantidad?: number;
  dias?: number;
}

function buildOrderItemsPayload(
  pricing: ReturnType<typeof priceCart>,
  catalog: Awaited<ReturnType<typeof loadPriceCatalog>>,
  isPro: boolean,
) {
  const rows: OrderItemPayload[] = [];

  const destacarDaily = isPro ? (catalog.destacar_daily_pro ?? catalog.destacar_daily) : catalog.destacar_daily;
  const instagramDaily = isPro ? (catalog.instagram_daily_pro ?? catalog.instagram_daily) : catalog.instagram_daily;

  for (const item of pricing.items) {
    const allDates = [...new Set(item.blocks.flatMap((b) => b.dates))].sort();


    for (const block of item.block_prices) {
      rows.push({
        promo_id: item.promo_id,
        item_type: `promo_${block.duration}`,
        unit_price: block.precio_por_dia,
        subtotal: block.subtotal,
        fechas: block.fechas,
        cantidad: block.dias,
        dias: block.dias,
      });
    }


    if (item.home_cost > 0) {
      rows.push({
      promo_id: item.promo_id,
      item_type: 'highlight_home',
        unit_price: destacarDaily,
      subtotal: item.home_cost,
      fechas: (item as any).highlight_home_dates ?? allDates,
      cantidad: ((item as any).highlight_home_dates ?? allDates).length,
      dias: ((item as any).highlight_home_dates ?? allDates).length,
    });
  }
  if (item.instagram_cost > 0) {
    rows.push({
      promo_id: item.promo_id,
      item_type: 'highlight_instagram',
        unit_price: instagramDaily,
      subtotal: item.instagram_cost,
      fechas: (item as any).highlight_instagram_dates ?? allDates,
      cantidad: ((item as any).highlight_instagram_dates ?? allDates).length,
      dias: ((item as any).highlight_instagram_dates ?? allDates).length,
    });
  }
  }

  if (pricing.discount > 0) {
    rows.push({
      promo_id: null,
      item_type: 'discount',
      unit_price: -pricing.discount,
      subtotal: -pricing.discount,
      fechas: null,
    });
  }

  return rows;
}

export const POST = async ({ request, locals }: any) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);

  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return json({ error: 'No tenés un comercio registrado' }, 404);

  const body = await request.json();
  const type: 'promos' | 'subscription' = body.type;

  let total = 0;
  let orderItemsPayload: OrderItemPayload[] = [];
  let mpTitle = '';

  if (type === 'subscription') {
    total = PRO_PLAN_PRICE;
    orderItemsPayload = [
      { promo_id: null, item_type: 'pro_subscription', unit_price: total, subtotal: total, fechas: null },
    ];
    mpTitle = 'PromosApp — Plan Pro (mensual)';
  } else {
    const items: CartItemInput[] = body.items ?? [];
    if (items.length === 0) return json({ error: 'El carrito está vacío' }, 400);

    for (const item of items) {
      const allDates = item.blocks.flatMap((b) => b.dates);
      if (allDates.length === 0) {
        return json({ error: `La promo ${item.promo_id} no tiene días de publicación seleccionados.` }, 400);
      }
    }

    const { data: comercios } = await locals.supabase
      .from('comercio')
      .select('id')
      .eq('id_vendedor', seller.owner_id);

    const comercioIds = (comercios ?? []).map((c) => c.id);

    const { data: ownPromos } = await locals.supabase
      .from('promo')
      .select('id')
      .in('id_comercio', comercioIds)
      .in('id', items.map((i) => i.promo_id));

    const ownIds = new Set((ownPromos ?? []).map((p: any) => p.id));
    if (items.some((i) => !ownIds.has(i.promo_id))) {
      return json({ error: 'Alguna promo del carrito no te pertenece' }, 403);
    }

    const catalog = await loadPriceCatalog();
    const pricing = priceCart(items, catalog, seller.is_pro);
    total = pricing.total;
      orderItemsPayload = buildOrderItemsPayload(pricing, catalog, seller.is_pro);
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
    .filter(
      (it) =>
        it.item_type.startsWith('promo_') ||
        it.item_type === 'highlight_home' ||
        it.item_type === 'highlight_instagram',
    )
    .reduce((acc, it) => acc + it.subtotal, 0);

  const descuento = orderItemsPayload
    .filter((it) => it.item_type === 'discount')
    .reduce((acc, it) => acc + Math.abs(it.subtotal), 0);

  const { data: order, error: orderError } = await locals.supabase
    .from('orden')
    .insert({
      id_vendedor: seller.owner_id,
      estado: 'PENDING',
      subtotal,
      descuento,
      total,
    })
    .select()
    .single();
  if (orderError) return json({ error: orderError.message }, 500);

  await locals.supabase.from('orden_item').insert(
    orderItemsPayload.map((it) => ({
      id_orden: order.id,
      cantidad: it.cantidad ?? 1,
      precio_unitario: it.unit_price,
      subtotal: it.subtotal,
      id_promo: it.promo_id,
      descripcion: it.item_type,
      fechas: it.fechas,
      dias: it.dias ?? null,
    })),
  );

  const siteUrl = 'https://promosapp.ar';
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
}
