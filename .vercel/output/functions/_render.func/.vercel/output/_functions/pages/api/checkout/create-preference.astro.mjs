import { g as getOwnSeller } from '../../../chunks/sellerAuth_CuvYuoBl.mjs';
import { p as priceCart, a as PRO_PLAN_PRICE } from '../../../chunks/pricing_C3lHRbFD.mjs';
import { g as getPreferenceClient } from '../../../chunks/mercadopago_DOBweSdX.mjs';
export { renderers } from '../../../renderers.mjs';

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function buildOrderItemsPayload(pricing) {
  const rows = [];
  for (const item of pricing.items) {
    const allDates = [...new Set(item.blocks.flatMap((b) => b.dates))].sort();
    for (const block of item.blocks) {
      const blockBase = item.base_price > 0 ? block.duration === "1d" ? 990 : block.duration === "3d" ? 2228 : 5198 : 0;
      rows.push({
        promo_id: item.promo_id,
        item_type: `promo_${block.duration}`,
        unit_price: blockBase,
        subtotal: blockBase,
        fechas: block.dates
      });
    }
    if (item.gold_cost > 0) {
      rows.push({ promo_id: item.promo_id, item_type: "gold", unit_price: item.gold_cost, subtotal: item.gold_cost, fechas: allDates });
    }
    if (item.home_cost > 0) {
      rows.push({ promo_id: item.promo_id, item_type: "highlight_home", unit_price: item.home_cost, subtotal: item.home_cost, fechas: allDates });
    }
    if (item.instagram_cost > 0) {
      rows.push({ promo_id: item.promo_id, item_type: "highlight_instagram", unit_price: item.instagram_cost, subtotal: item.instagram_cost, fechas: allDates });
    }
  }
  if (pricing.discount > 0) {
    rows.push({ promo_id: null, item_type: "discount", unit_price: -pricing.discount, subtotal: -pricing.discount, fechas: null });
  }
  return rows;
}
const POST = async ({ request, locals }) => {
  if (!locals.user) return json({ error: "No autenticado" }, 401);
  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return json({ error: "No tenés un comercio registrado" }, 404);
  const body = await request.json();
  const type = body.type;
  let total = 0;
  let orderItemsPayload = [];
  let mpTitle = "";
  if (type === "subscription") {
    total = PRO_PLAN_PRICE;
    orderItemsPayload = [
      { promo_id: null, item_type: "pro_subscription", unit_price: total, subtotal: total, fechas: null }
    ];
    mpTitle = "PromosApp — Plan Pro (mensual)";
  } else {
    const items = body.items ?? [];
    if (items.length === 0) return json({ error: "El carrito está vacío" }, 400);
    const { data: comercios } = await locals.supabase.from("comercio").select("id").eq("id_vendedor", seller.owner_id);
    const comercioIds = (comercios ?? []).map((c) => c.id);
    const { data: ownPromos } = await locals.supabase.from("promo").select("id").in("id_comercio", comercioIds).in("id", items.map((i) => i.promo_id));
    const ownIds = new Set((ownPromos ?? []).map((p) => p.id));
    if (items.some((i) => !ownIds.has(i.promo_id))) {
      return json({ error: "Alguna promo del carrito no te pertenece" }, 403);
    }
    const pricing = priceCart(items, seller.is_pro);
    total = pricing.total;
    orderItemsPayload = buildOrderItemsPayload(pricing);
    mpTitle = items.length > 1 ? `PromosApp — ${items.length} publicaciones` : "PromosApp — Publicación de promo";
  }
  if (total <= 0) {
    return json(
      { error: "El total es $0. Con Plan Pro y sin upsells, usá /api/checkout/activate-free en vez de esto." },
      400
    );
  }
  const subtotal = orderItemsPayload.filter((it) => it.item_type.startsWith("promo_") || it.item_type === "gold" || it.item_type === "highlight_home" || it.item_type === "highlight_instagram").reduce((acc, it) => acc + it.subtotal, 0);
  const descuento = orderItemsPayload.filter((it) => it.item_type === "discount").reduce((acc, it) => acc + Math.abs(it.subtotal), 0);
  const { data: order, error: orderError } = await locals.supabase.from("orden").insert({
    id_vendedor: seller.owner_id,
    estado: "PENDING",
    subtotal,
    descuento,
    total
  }).select().single();
  if (orderError) return json({ error: orderError.message }, 500);
  await locals.supabase.from("orden_item").insert(orderItemsPayload.map((it) => ({
    id_orden: order.id,
    cantidad: 1,
    precio_unitario: it.unit_price,
    subtotal: it.subtotal,
    id_promo: it.promo_id,
    descripcion: it.item_type,
    fechas: it.fechas
  })));
  const siteUrl = "http://localhost:4321";
  const isProduction = true;
  const back_urls = {
    success: `${siteUrl}/checkout/resultado?estado=success&order=${order.id}`,
    failure: `${siteUrl}/checkout/resultado?estado=failure&order=${order.id}`,
    pending: `${siteUrl}/checkout/resultado?estado=pending&order=${order.id}`
  };
  try {
    const preference = await getPreferenceClient().create({
      body: {
        items: [{ id: order.id, title: mpTitle, quantity: 1, unit_price: total, currency_id: "ARS" }],
        external_reference: order.id,
        back_urls,
        ...isProduction && { auto_return: "approved" },
        notification_url: `${siteUrl}/api/checkout/webhook`
      }
    });
    return json({ init_point: preference.init_point, order_id: order.id });
  } catch (err) {
    return json({ error: err.message ?? "Error creando la preferencia de pago en Mercado Pago" }, 500);
  }
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
