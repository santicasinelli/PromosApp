import { getPaymentClient } from '../../../lib/mercadopago';
import { getSupabaseServiceClient } from '../../../lib/supabaseServer';
import { loadPriceCatalog, loadPublicationPlanIds } from '../../../lib/priceCatalog';
export const POST = async ({ request, url }: any) => {
  const body = await request.json().catch(() => ({}));
  const paymentId = body?.data?.id ?? url.searchParams.get('data.id') ?? url.searchParams.get('id');
  if (!paymentId) return new Response('ok', { status: 200 });
  const supabase = getSupabaseServiceClient();
  try {
    const payment = await getPaymentClient().get({ id: paymentId });
    const orderId = payment.external_reference;
    if (!orderId) return new Response('ok', { status: 200 });
    const { data: order } = await supabase.from('orden').select('*').eq('id', orderId).maybeSingle();
    if (!order) return new Response('ok', { status: 200 });
    if (order.estado === 'PAID') return new Response('ok', { status: 200 });
    const newEstado =
      payment.status === 'approved' ? 'PAID' : payment.status === 'rejected' ? 'REJECTED' : order.estado;
    await supabase
      .from('orden')
      .update({ estado: newEstado })
      .eq('id', orderId);
    if (newEstado === 'PAID') {
      const { data: items } = await supabase.from('orden_item').select('*').eq('id_orden', orderId);
      const now = new Date();
      const [planByDays, catalog] = await Promise.all([
        loadPublicationPlanIds(supabase),
        loadPriceCatalog({ client: supabase }),
      ]);
      const byPromo = new Map<string, typeof items>();
      for (const item of items ?? []) {
        if (item.descripcion === 'pro_subscription') continue;
        if (!item.id_promo) continue;
        const list = byPromo.get(item.id_promo) ?? [];
        list.push(item);
        byPromo.set(item.id_promo, list);
      }
      for (const [promoId, promoItems] of byPromo) {
        const promoRows = promoItems!.filter((i: any) => i.descripcion?.startsWith('promo_'));
        const allDates: string[] = [];
        for (const row of promoRows) {
          if (row.fechas && Array.isArray(row.fechas)) {
            allDates.push(...row.fechas);
          }
        }
        const uniqueDates = [...new Set(allDates)].sort();
        if (uniqueDates.length === 0) continue;
          const homeItem = promoItems!.find((i: any) => i.descripcion === 'highlight_home');
          const igItem = promoItems!.find((i: any) => i.descripcion === 'highlight_instagram');
          const hasHome = !!homeItem;
          const hasInstagram = !!igItem;
          const homeDates: string[] = homeItem?.fechas && Array.isArray(homeItem.fechas) ? [...homeItem.fechas].sort() : [];
          const igDates: string[] = igItem?.fechas && Array.isArray(igItem.fechas) ? [...igItem.fechas].sort() : [];
        const basePrice = promoRows.reduce((acc: number, i: any) => acc + (i.subtotal ?? 0), 0);
        const upsellPrice = promoItems!
          .filter((i: any) => !i.descripcion?.startsWith('promo_') && i.descripcion !== 'discount')
          .reduce((acc: number, i: any) => acc + (i.subtotal ?? 0), 0);
        const totalPrice = promoItems!.reduce((acc: number, i: any) => acc + (i.subtotal ?? 0), 0);
        const inicio = uniqueDates[0] + 'T00:00:00Z';
        const lastDate = uniqueDates[uniqueDates.length - 1];
        const finDate = new Date(lastDate + 'T00:00:00');
        finDate.setDate(finDate.getDate() + 1);
        const fin = finDate.toISOString();
        const totalDays = uniqueDates.length;
        const planId = planByDays.get(totalDays) ?? null;
        await supabase
          .from('promo')
          .update({ estado: 'PUBLISHED', updated_at: now.toISOString() })
          .eq('id', promoId);
        await supabase.from('promo_publicacion').insert({
          id_promo: promoId,
          id_plan_publicacion: planId,
          inicio,
          fin,
          fechas: uniqueDates,
          destacar: hasHome,
          publicar_instagram: hasInstagram,
          precio_base: basePrice,
          precio_adicionales: upsellPrice,
          precio_total: totalPrice,
          estado: 'CONFIRMED',
        });
      }
      const hasSubscription = (items ?? []).some((i: any) => i.descripcion === 'pro_subscription');
      if (hasSubscription) {
        const DAY_MS = 24 * 60 * 60 * 1000;
        const { data: proPlan } = await supabase
          .from('plan')
          .select('id')
          .eq('tipo', 'PRO')
          .single();
        if (proPlan) {
          const periodEnd = new Date(now.getTime() + 30 * DAY_MS);
          await supabase.from('suscripcion').insert({
            id_vendedor: order.id_vendedor,
            id_plan: proPlan.id,
            estado: 'ACTIVE',
            inicio: now.toISOString(),
            fin: periodEnd.toISOString(),
          });
        }
      }
    }
    return new Response('ok', { status: 200 });
  } catch (err) {
    console.error('Error procesando webhook de Mercado Pago:', err);
    return new Response('ok', { status: 200 });
  }
};