import { a as getPaymentClient } from '../../../chunks/mercadopago_DOBweSdX.mjs';
import { a as getSupabaseServiceClient } from '../../../chunks/supabaseServer_hUN5pG2m.mjs';
import { D as DURATION_DAYS } from '../../../chunks/pricing_BG43dUPJ.mjs';
export { renderers } from '../../../renderers.mjs';

const DAY_MS = 24 * 60 * 60 * 1e3;
const POST = async ({ request, url }) => {
  const body = await request.json().catch(() => ({}));
  const paymentId = body?.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id");
  if (!paymentId) return new Response("ok", { status: 200 });
  const supabase = getSupabaseServiceClient();
  try {
    const payment = await getPaymentClient().get({ id: paymentId });
    const orderId = payment.external_reference;
    if (!orderId) return new Response("ok", { status: 200 });
    const { data: order } = await supabase.from("orden").select("*").eq("id", orderId).maybeSingle();
    if (!order) return new Response("ok", { status: 200 });
    if (order.estado === "PAID") return new Response("ok", { status: 200 });
    const newEstado = payment.status === "approved" ? "PAID" : payment.status === "rejected" ? "REJECTED" : order.estado;
    await supabase.from("orden").update({ estado: newEstado }).eq("id", orderId);
    if (newEstado === "PAID") {
      const { data: items } = await supabase.from("orden_item").select("*").eq("id_orden", orderId);
      const now = /* @__PURE__ */ new Date();
      const byPromo = /* @__PURE__ */ new Map();
      for (const item of items ?? []) {
        if (item.descripcion === "pro_subscription") continue;
        if (!item.id_promo) continue;
        const list = byPromo.get(item.id_promo) ?? [];
        list.push(item);
        byPromo.set(item.id_promo, list);
      }
      for (const [promoId, promoItems] of byPromo) {
        const baseRow = promoItems.find((i) => i.descripcion?.startsWith("promo_"));
        const duration = baseRow?.descripcion?.replace("promo_", "") ?? "1d";
        const days = DURATION_DAYS[duration] ?? 1;
        const endsAt = new Date(now.getTime() + days * DAY_MS);
        const isGold = promoItems.some((i) => i.descripcion === "gold");
        const hasHome = promoItems.some((i) => i.descripcion === "highlight_home");
        const hasInstagram = promoItems.some((i) => i.descripcion === "highlight_instagram");
        await supabase.from("promo").update({ estado: "ACTIVE", updated_at: now.toISOString() }).eq("id", promoId);
        await supabase.from("promo_publicacion").insert({
          id_promo: promoId,
          inicio: now.toISOString(),
          fin: endsAt.toISOString(),
          destacar: isGold || hasHome,
          publicar_instagram: isGold || hasInstagram,
          precio_base: baseRow?.subtotal ?? 0,
          precio_total: promoItems.reduce((acc, i) => acc + (i.subtotal ?? 0), 0),
          estado: "ACTIVE"
        });
      }
      const hasSubscription = (items ?? []).some((i) => i.descripcion === "pro_subscription");
      if (hasSubscription) {
        const { data: proPlan } = await supabase.from("plan").select("id").eq("tipo", "PRO").single();
        if (proPlan) {
          const periodEnd = new Date(now.getTime() + 30 * DAY_MS);
          await supabase.from("suscripcion").insert({
            id_vendedor: order.id_vendedor,
            id_plan: proPlan.id,
            estado: "ACTIVE",
            inicio: now.toISOString(),
            fin: periodEnd.toISOString()
          });
        }
      }
    }
    return new Response("ok", { status: 200 });
  } catch (err) {
    console.error("Error procesando webhook de Mercado Pago:", err);
    return new Response("ok", { status: 200 });
  }
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
