import type { APIRoute } from 'astro';
import { getPaymentClient } from '../../../lib/mercadopago';
import { getSupabaseServiceClient } from '../../../lib/supabaseServer';
import { DURATION_DAYS, type Duration } from '../../../lib/pricing';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Notificación de Mercado Pago. Siempre respondemos 200 (incluso en errores
 * ya logueados) para que MP no reintente indefinidamente; los reintentos
 * agresivos de MP ante cualquier 4xx/5xx son más ruido que ayuda acá.
 *
 * Nota de seguridad: nunca confiamos en el `status` que venga en el body del
 * webhook (alguien podría falsificarlo). Solo tomamos el `id` del pago y
 * pedimos el estado real a la API de Mercado Pago con nuestro propio
 * access token — la fuente de verdad siempre es esa llamada, no el POST
 * entrante. Para producción, además conviene validar el header
 * `x-signature` (ver docs de Mercado Pago) antes de esto.
 */
export const POST: APIRoute = async ({ request, url }) => {
  const body = await request.json().catch(() => ({}));
  const paymentId = body?.data?.id ?? url.searchParams.get('data.id') ?? url.searchParams.get('id');

  if (!paymentId) return new Response('ok', { status: 200 });

  const supabase = getSupabaseServiceClient();

  try {
    const payment = await getPaymentClient().get({ id: paymentId });
    const orderId = payment.external_reference;
    if (!orderId) return new Response('ok', { status: 200 });

    const { data: order } = await supabase.from('orders').select('*').eq('id', orderId).maybeSingle();
    if (!order) return new Response('ok', { status: 200 });

    // Ya procesado (MP reenvía notificaciones); no duplicar la activación.
    if (order.status === 'paid') return new Response('ok', { status: 200 });

    const newStatus =
      payment.status === 'approved' ? 'paid' : payment.status === 'rejected' ? 'rejected' : order.status;

    await supabase
      .from('orders')
      .update({ status: newStatus, mp_payment_id: String(payment.id), updated_at: new Date().toISOString() })
      .eq('id', orderId);

    if (newStatus === 'paid') {
      const { data: items } = await supabase.from('order_items').select('*').eq('order_id', orderId);
      const now = new Date();

      // Agrupamos por promo_id porque cada promo puede tener varias filas
      // (precio base + gold/highlight por separado, ver create-preference.ts).
      const byPromo = new Map<string, typeof items>();
      for (const item of items ?? []) {
        if (item.item_type === 'pro_subscription') continue;
        const list = byPromo.get(item.promo_id) ?? [];
        list.push(item);
        byPromo.set(item.promo_id, list);
      }

      for (const [promoId, promoItems] of byPromo) {
        const baseRow = promoItems!.find((i: any) => i.item_type.startsWith('promo_'));
        const duration = (baseRow?.item_type.replace('promo_', '') as Duration) ?? '1d';
        const days = DURATION_DAYS[duration] ?? 1;
        const endsAt = new Date(now.getTime() + days * DAY_MS);

        const isGold = promoItems!.some((i: any) => i.item_type === 'gold');
        const hasHome = promoItems!.some((i: any) => i.item_type === 'highlight_home');
        const hasInstagram = promoItems!.some((i: any) => i.item_type === 'highlight_instagram');

        await supabase
          .from('promos')
          .update({
            status: 'active',
            duration,
            starts_at: now.toISOString(),
            ends_at: endsAt.toISOString(),
            is_gold: isGold,
            highlight_home: isGold || hasHome,
            highlight_instagram: isGold || hasInstagram,
            updated_at: now.toISOString(),
          })
          .eq('id', promoId);
      }

      const hasSubscription = (items ?? []).some((i: any) => i.item_type === 'pro_subscription');
      if (hasSubscription) {
        const periodEnd = new Date(now.getTime() + 30 * DAY_MS);
        await supabase
          .from('sellers')
          .update({ is_pro: true, pro_active_until: periodEnd.toISOString() })
          .eq('id', order.seller_id);
        await supabase
          .from('subscriptions')
          .upsert(
            { seller_id: order.seller_id, status: 'active', current_period_end: periodEnd.toISOString() },
            { onConflict: 'seller_id' },
          );
      }
    }

    return new Response('ok', { status: 200 });
  } catch (err) {
    console.error('Error procesando webhook de Mercado Pago:', err);
    return new Response('ok', { status: 200 });
  }
};
