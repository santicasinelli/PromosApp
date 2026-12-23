import { getPaymentClient } from '../../../lib/mercadopago';
import { getSupabaseServiceClient } from '../../../lib/supabaseServer';
import { loadPublicationPlanIds } from '../../../lib/priceCatalog';
import { ventanaPublicacion } from '../../../lib/promos';
import { countActivePromos, getSellerComercioIds, ESTADOS_PROMO_ACTIVA } from '../../../lib/sellerAuth';
import {limiteComercial} from '../../../lib/controlVenta'
import { activePromosLimitMessage } from '../../../lib/pricing';
import { findCupoConflict, cupoLimitMessage, findComercioConflict, comercioConflictMessage, type CupoSolicitud } from '../../../lib/cupos';

export const POST = async ({ request, url }: any) => {
  const body = await request.json().catch(() => ({}));
  const paymentId = body?.data?.id ?? url.searchParams.get('data.id') ?? url.searchParams.get('id');
  if (!/^\d{1,24}$/.test(String(paymentId))) return new Response('ok', { status: 200 });

  const supabase = getSupabaseServiceClient();

  try {
    const payment = await getPaymentClient().get({ id: paymentId });
    const orderId = payment.external_reference;
    if (!orderId||!/^[-0-9a-f]{36}$/i.test(orderId)) return new Response('ok', { status: 200 });

    const { data: order } = await supabase.from('orden').select('*').eq('id', orderId).maybeSingle();
    if (!order) return new Response('ok', { status: 200 });

    if (order.estado === 'PAID') return new Response('ok', { status: 200 });

    // `orden_estado` no tiene 'REJECTED': un pago rechazado deja la orden
    // CANCELLED (README 15.1).
    const newEstado =
      payment.status === 'approved' ? 'PAID' : payment.status === 'rejected' ? 'CANCELLED' : order.estado;

    if (payment.status === 'approved') {
      // El total quedó congelado en la orden: si lo que cobró Mercado Pago no
      // coincide, la publicación no se confirma.
      const charged = Number(payment.transaction_amount ?? 0);
      const expected = Number(order.total);
      if (payment.currency_id !== 'ARS' || !Number.isFinite(charged) || Math.abs(charged - expected) >= 0.01) {
        console.error(`Monto pagado (${charged}) distinto del total de la orden ${orderId} (${expected})`);
        return new Response('ok', { status: 200 });
      }
    }

    // Reclamo atómico de la orden: solo el primer webhook que logra mover el
    // estado pasa de acá. Mercado Pago puede reenviar la misma notificación en
    // paralelo; sin esto, dos ejecuciones simultáneas leían `order.estado`
    // antes de que la otra actualizara y ambas publicaban (promo_publicacion
    // duplicada, cupos contados dos veces).
    const { data: updated, error: orderError } = await supabase
      .from('orden')
      .update({ estado: newEstado })
      .eq('id', orderId)
      .neq('estado', 'PAID')
      .select('id');
    if (orderError) {
      console.error('No se pudo actualizar la orden:', orderError.message);
      return new Response('ok', { status: 200 });
    }
    if (!updated || updated.length === 0) return new Response('ok', { status: 200 });

    if (newEstado === 'PAID') {
      const { data: items } = await supabase.from('orden_item').select('*').eq('id_orden', orderId);
      const now = new Date();

      // El SDK todavía no tipa `payment.order`: es el "Order ID" que muestra el
      // panel de Mercado Pago (distinto del id del pago).
      const paymentOrderId = (payment as { order?: { id?: string | number } }).order?.id;

      const pagoRow = {
        id_orden: orderId,
        proveedor: 'MERCADO_PAGO',
        proveedor_id: String(paymentId),
        proveedor_orden_id: paymentOrderId == null ? null : String(paymentOrderId),
        valor: Number(payment.transaction_amount ?? order.total),
        moneda: 'ARS',
        metodo_pago: payment.payment_method?.id ?? null,
        pagado_en: now.toISOString(),
      };

      const byPromo = new Map<string, NonNullable<typeof items>>();
      for (const item of items ?? []) {
        if (item.descripcion === 'pro_subscription') continue;
        if (!item.id_promo) continue;
        const list = byPromo.get(item.id_promo) ?? [];
        list.push(item);
        byPromo.set(item.id_promo, list);
      }

      // Última puerta del límite de promos activas. `create-preference` ya lo
      // validó, pero entre el pago y este webhook el vendedor puede haber
      // publicado otras promos, así que se re-chequea acá: si se pasó, no se
      // publica, la orden queda CANCELLED y el pago se registra igual para que
      // quede pendiente de reembolso (`pago.estado` → REFUNDED).
      const { data: activeSub } = await supabase
        .from('suscripcion')
        .select('id, fin')
        .eq('id_vendedor', order.id_vendedor)
        .eq('estado', 'ACTIVE')
        .order('inicio', { ascending: false })
        .limit(1)
        .maybeSingle();

      // Si la propia orden trae el Plan Pro, la suscripción se activa más abajo
      // en este mismo webhook: para el límite ya cuenta como Pro.
      const compraPro = (items ?? []).some((i: any) => i.descripcion === 'pro_subscription');
      const subVigente = !!activeSub && (!activeSub.fin || new Date(activeSub.fin) > now);
      const limit = await limiteComercial(compraPro || subVigente);
      const comercioIds = await getSellerComercioIds(supabase, order.id_vendedor);
      const activeCount = await countActivePromos(supabase, comercioIds);

      // Re-publicar una promo que ya está activa no consume cupo nuevo.
      const { data: yaActivas } = await supabase
        .from('promo')
        .select('id')
        .in('id', [...byPromo.keys()])
        .in('estado', [...ESTADOS_PROMO_ACTIVA]);
      const nuevas = byPromo.size - (yaActivas ?? []).length;

      if (byPromo.size > 0 && activeCount + nuevas > limit) {
        console.error(
          `Orden ${orderId}: ${activeCount} promos activas + ${nuevas} por publicar supera el límite de ${limit}. ${activePromosLimitMessage(limit, compraPro || subVigente)} Orden cancelada.`,
        );
        await supabase.from('pago').insert({ ...pagoRow, estado: 'APPROVED' });
        await supabase.from('orden').update({ estado: 'CANCELLED' }).eq('id', orderId);
        return new Response('ok', { status: 200 });
      }

      // Última puerta del cupo diario de "Destacar en Inicio" (Instagram no
      // tiene tope diario). El trigger de `promo_publicacion` también lo exige;
      // acá se evita dejar la orden PAID sin publicar si el cupo se llenó entre
      // el checkout y el pago.
      const cupoSolicitudes: CupoSolicitud[] = [];
      for (const promoItems of byPromo.values()) {
        const homeItem = promoItems.find((i: any) => i.descripcion === 'highlight_home');
        if (homeItem?.fechas?.length) {
          cupoSolicitudes.push({ fechas: homeItem.fechas });
        }
      }
      const cupoConflict = await findCupoConflict(supabase, cupoSolicitudes);
      if (cupoConflict) {
        console.error(`Orden ${orderId}: ${cupoLimitMessage(cupoConflict)} Orden cancelada.`);
        await supabase.from('pago').insert({ ...pagoRow, estado: 'APPROVED' });
        await supabase.from('orden').update({ estado: 'CANCELLED' }).eq('id', orderId);
        return new Response('ok', { status: 200 });
      }

      // Última puerta del tope por comercio: una sola destacada en Inicio y una
      // sola para Instagram por día. Igual que el cupo diario, puede haberse
      // llenado entre el checkout y el pago, así que se re-chequea acá.
      const { data: promosCarrito } = await supabase
        .from('promo')
        .select('id, id_comercio, bloqueada, aprobada, campania')
        .in('id_comercio',comercioIds)
        .in('id', [...byPromo.keys()]);
      if(byPromo.size && (promosCarrito?.length!==byPromo.size||promosCarrito.some(p=>p.bloqueada||p.campania?.pro&&!p.aprobada))){
        await supabase.from('pago').insert({...pagoRow,estado:'APPROVED'})
        await supabase.from('orden').update({estado:'CANCELLED'}).eq('id',orderId)
        return new Response('ok')
      }
      const comercioDePromo = new Map((promosCarrito ?? []).map((p: any) => [p.id, p.id_comercio]));

      const comercioConflict = await findComercioConflict(
        supabase,
        [...byPromo.entries()].flatMap(([promoId, promoItems]) => {
          const id_comercio = comercioDePromo.get(promoId);
          if (!id_comercio) return [];
          const homeItem = promoItems.find((i: any) => i.descripcion === 'highlight_home');
          const igItem = promoItems.find((i: any) => i.descripcion === 'highlight_instagram');
          return [
            {
              id_promo: promoId,
              id_comercio,
              destacar_fechas: (homeItem?.fechas ?? []) as string[],
              instagram_fechas: (igItem?.fechas ?? []) as string[],
            },
          ];
        }),
      );
      if (comercioConflict) {
        console.error(`Orden ${orderId}: ${comercioConflictMessage(comercioConflict)} Orden cancelada.`);
        await supabase.from('pago').insert({ ...pagoRow, estado: 'APPROVED' });
        await supabase.from('orden').update({ estado: 'CANCELLED' }).eq('id', orderId);
        return new Response('ok', { status: 200 });
      }

      await supabase.from('pago').insert({ ...pagoRow, estado: 'APPROVED' });

      const planByDays = await loadPublicationPlanIds(supabase);

      for (const [promoId, promoItems] of byPromo) {
        const promoRows = promoItems.filter((i: any) => String(i.descripcion).startsWith('promo_'));
        const allDates: string[] = [];
        for (const row of promoRows) {
          if (row.fechas && Array.isArray(row.fechas)) {
            allDates.push(...row.fechas);
          }
        }
        const uniqueDates = [...new Set(allDates)].sort();
        if (uniqueDates.length === 0) continue;

        const homeItem = promoItems.find((i: any) => i.descripcion === 'highlight_home');
        const igItem = promoItems.find((i: any) => i.descripcion === 'highlight_instagram');
        const hasHome = !!homeItem;
        const hasInstagram = !!igItem;

        // `precio_base`/`precio_adicionales`/`precio_total` salen de los ítems
        // congelados: precio_por_dia × días ya está en `subtotal`.
        const basePrice = promoRows.reduce((acc: number, i: any) => acc + Number(i.subtotal ?? 0), 0);
        const upsellPrice = promoItems
          .filter((i: any) => !String(i.descripcion).startsWith('promo_'))
          .reduce((acc: number, i: any) => acc + Number(i.subtotal ?? 0), 0);
        const totalPrice = basePrice + upsellPrice;

        // De 00:00 ART del primer día a 00:00 ART del día siguiente al último:
        // con medianoche UTC el día terminaba a las 21:00 ART.
        const { inicio, fin } = ventanaPublicacion(uniqueDates);

        // El plan se busca por la cantidad de días publicados. Si el vendedor
        // combinó bloques de duraciones distintas no hay un plan que lo cubra:
        // se deja el id en NULL en vez de apuntar a un plan equivocado.
        const planId = planByDays.get(uniqueDates.length) ?? null;

        await supabase
          .from('promo')
          .update({ estado: 'PUBLISHED', updated_at: now.toISOString() })
          .eq('id', promoId);

        // Publicación financiada con compra individual: `id_plan_publicacion` /
        // `id_orden_item` y nunca `id_suscripcion` (README 12.1, regla de origen).
        const { error: pubError } = await supabase.from('promo_publicacion').insert({
          id_promo: promoId,
          id_plan_publicacion: planId,
          id_orden_item: promoRows[0]?.id ?? null,
          inicio,
          fin,
          fechas: uniqueDates,
          destacar: hasHome,
          publicar_instagram: hasInstagram,
          destacar_fechas: hasHome
            ? (homeItem?.fechas ?? []).filter((d: string) => uniqueDates.includes(d))
            : [],
          instagram_fechas: hasInstagram
            ? (igItem?.fechas ?? []).filter((d: string) => uniqueDates.includes(d))
            : [],
          precio_base: basePrice,
          precio_adicionales: upsellPrice,
          precio_total: totalPrice,
          estado: 'CONFIRMED',
        });
        if (pubError) {
          // El trigger de la base es la última palabra: si entre el chequeo de
          // arriba y este insert otra compra ocupó el día, la publicación no se
          // crea. Se deja registro para revisar la orden (el pago ya se guardó).
          console.error(
            `Orden ${orderId}: no se pudo publicar la promo ${promoId}: ${pubError.message}`,
          );
        }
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
          const periodEnd = new Date(now.getTime() + (order.dias_plan_comercial??30) * DAY_MS);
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