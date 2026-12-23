import {
  getOwnSeller,
  countActivePromos,
  getSellerComercioIds,
  ESTADOS_PROMO_ACTIVA,
} from '../../../lib/sellerAuth';
import {
  priceCart,
  activePromosLimitMessage,
  maxActivePromos,
  type CartItemInput,
} from '../../../lib/pricing';
import {getSupabaseServiceClient} from '../../../lib/supabaseServer'
import { getPreferenceClient, isTestMode } from '../../../lib/mercadopago';
import { loadAdditionalIds, loadPriceCatalog } from '../../../lib/priceCatalog';
import {validarCarrito,limiteComercial,calendarioValido} from '../../../lib/controlVenta'
import { findCupoConflict, cupoLimitMessage, findComercioConflict, comercioConflictMessage } from '../../../lib/cupos';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/**
 * URL del checkout a la que se manda al comprador.
 *
 * `init_point` apunta al checkout de producción: aunque la credencial sea de
 * prueba, el pago queda marcado por Mercado Pago con `live_mode: true`. En modo
 * prueba hay que usar `sandbox_init_point` (https://sandbox.mercadopago.com.ar)
 * para que el pago sea realmente de sandbox.
 */
function getCheckoutUrl(preference: { init_point?: string; sandbox_init_point?: string }) {
  if (!isTestMode()) return preference.init_point;
  if(!preference.sandbox_init_point)throw Error('Sandbox no disponible')
  return preference.sandbox_init_point;
}

interface OrderItemPayload {
  promo_id: string | null;
  item_type: string;
  unit_price: number;
  subtotal: number;
  fechas: string[] | null;
  cantidad: number;
  dias: number | null;
  id_adicional: string | null;
  id_plan: string | null;
}

/**
 * Una fila de `orden_item` por concepto comprado.
 *
 * El descuento por combinar promos NO va como fila: la base exige
 * `precio_unitario >= 0` y que la fila referencie plan, adicional o promo, así
 * que un ítem negativo sin referencia es rechazado. El descuento queda
 * congelado en `orden.descuento`.
 *
 * `unit_price` es lo que se cobra por día (0 con Plan Pro), nunca el precio de
 * catálogo, para respetar `CHECK (subtotal = cantidad × precio_unitario)`.
 */
function buildOrderItemsPayload(
  pricing: ReturnType<typeof priceCart>,
  adicionales: Map<string, string>,
) {
  const rows: OrderItemPayload[] = [];

  for (const item of pricing.items) {
    for (const block of item.block_prices) {
      rows.push({
        promo_id: item.promo_id,
        item_type: `promo_${block.duration}`,
        unit_price: block.precio_unitario,
        subtotal: block.subtotal,
        fechas: block.fechas,
        cantidad: block.dias,
        dias: block.dias,
        id_adicional: null,
        id_plan: null,
      });
    }

    if (item.home_cost > 0) {
      rows.push({
        promo_id: item.promo_id,
        item_type: 'highlight_home',
        unit_price: item.home_unit_price,
        subtotal: item.home_cost,
        fechas: item.highlight_home_dates,
        cantidad: item.highlight_home_dates.length,
        dias: item.highlight_home_dates.length,
        id_adicional: adicionales.get('destacar') ?? null,
        id_plan: null,
      });
    }

    if (item.instagram_cost > 0) {
      rows.push({
        promo_id: item.promo_id,
        item_type: 'highlight_instagram',
        unit_price: item.instagram_unit_price,
        subtotal: item.instagram_cost,
        fechas: item.highlight_instagram_dates,
        cantidad: item.highlight_instagram_dates.length,
        dias: item.highlight_instagram_dates.length,
        id_adicional: adicionales.get('instagram') ?? null,
        id_plan: null,
      });
    }
  }

  return rows;
}

export const POST = async ({ request, locals }: any) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);

  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return json({ error: 'No tenés un comercio registrado' }, 404);

  if(!isTestMode()&&import.meta.env.PROMOS_HABILITAR_COBROS!=='si')return json({error:'Cobros deshabilitados'},503)
  const siteUrl=import.meta.env.PUBLIC_SITE_URL?.replace(/\/$/,'')
  if(!siteUrl||!siteUrl.startsWith('https://')||(isTestMode()&&['promosapp.ar','www.promosapp.ar'].includes(new URL(siteUrl).hostname)))return json({error:'Configurá una URL HTTPS del entorno de pago'},503)
  const service=getSupabaseServiceClient()
  let diasPlan:number|null=null
  const body = await request.json();
  const type: 'promos' | 'subscription' = body.type;

  let total = 0;
  let subtotal = 0;
  let descuento = 0;
  let orderItemsPayload: OrderItemPayload[] = [];
  let mpTitle = '';

  if (type === 'subscription') {
    // No se vende Plan Pro encima de otro Plan Pro vigente.
    if (seller.is_pro) return json({ error: 'Ya tenés Plan Pro activo' }, 400);

    // `orden_item` exige que cada fila referencie plan, adicional o promo.
    const { data: proPlan } = await locals.supabase
      .from('plan')
      .select('id')
      .eq('tipo', 'PRO')
      .single();
    if (!proPlan) return json({ error: 'Plan Pro no disponible' }, 500);

    const {data:config}=await service.from('ah_config').select('*').single()
    if(!config||Number(config.precio_comercial)!==body.precio||config.dias_comerciales!==body.dias)return json({error:'Actualizamos el plan. Recargá antes de pagar.'},409)
    total = Number(config.precio_comercial);
    diasPlan=config.dias_comerciales
    subtotal = total;
    orderItemsPayload = [
      {
        promo_id: null,
        item_type: 'pro_subscription',
        unit_price: total,
        subtotal: total,
        fechas: null,
        cantidad: 1,
        dias: null,
        id_adicional: null,
        id_plan: proPlan.id,
      },
    ];
    mpTitle = 'PromosApp — Plan Pro (mensual)';
  } else {
    const items: CartItemInput[] = body.items ?? [];
    if (!calendarioValido(items))return json({error:'Revisá las fechas y la duración del carrito'},400)

    for (const item of items) {
      const allDates = item.blocks.flatMap((b) => b.dates);
      if (allDates.length === 0) {
        return json({ error: `La promo ${item.promo_id} no tiene días de publicación seleccionados.` }, 400);
      }
    }

    const comercioIds = await getSellerComercioIds(locals.supabase, seller.owner_id);

    const { data: ownPromos } = await locals.supabase
      .from('promo')
      .select('id, estado, campania,aprobada,bloqueada,precio,precio_anterior,id_categoria, id_comercio, promo_imagen ( path )')
      .in('id_comercio', comercioIds)
      .in('id', items.map((i) => i.promo_id));
    const fallo=validarCarrito(ownPromos,items)
    if(fallo)return json({error:fallo},400)

    const comercioDePromo = new Map<string,string>((ownPromos ?? []).map((p: any) => [p.id, p.id_comercio]));

    const ownIds = new Set((ownPromos ?? []).map((p: any) => p.id));
    if (items.some((i) => !ownIds.has(i.promo_id))) {
      return json({ error: 'Alguna promo del carrito no te pertenece' }, 403);
    }

    // La categoría es obligatoria: sin ella la promo no aparece en el mapa
    // (map_promos hace INNER JOIN con categoria). Se valida antes de cobrar.
    if ((ownPromos ?? []).some((p: any) => !p.id_categoria)) {
      return json({ error: 'Elegí una categoría antes de publicar la promo.' }, 400);
    }

    // La imagen también es obligatoria: es la foto de la tarjeta y del detalle.
    if ((ownPromos ?? []).some((p: any) => !(p.promo_imagen ?? []).length)) {
      return json({ error: 'Subí una imagen antes de publicar la promo.' }, 400);
    }

    // Límite de promos activas simultáneas del plan. Se valida acá y no en el
    // webhook para no cobrar por promos que después no se van a publicar: el
    // vendedor ya avisado puede finalizar o borrar una promo y reintentar.
    // Re-publicar una promo que ya está activa no consume cupo nuevo, así que
    // solo cuentan las del carrito que hoy no están activas.
    const limit = await limiteComercial(seller.is_pro);
    const activeCount = await countActivePromos(locals.supabase, comercioIds);
    const aPublicar = (ownPromos ?? []).filter(
      (p: any) => !ESTADOS_PROMO_ACTIVA.includes(p.estado),
    ).length;
    if (activeCount + aPublicar > limit) {
      return json(
        {
          error: activePromosLimitMessage(limit, seller.is_pro),
          limite: { max_activas: limit, activas: activeCount, a_publicar: aPublicar },
        },
        400,
      );
    }

    // El total a cobrar se recalcula desde la base: nunca se confía en el del cliente.
    const [catalog, adicionales] = await Promise.all([loadPriceCatalog(), loadAdditionalIds()]);
    const pricing = priceCart(items, catalog, seller.is_pro);

    // Cupo diario de "Destacar en Inicio" (Instagram no tiene tope diario): se
    // valida antes de cobrar (igual que el límite de promos activas). El trigger
    // de la base es la última palabra por si otra compra se adelanta entre este
    // chequeo y el pago.
    const cupoConflict = await findCupoConflict(
      locals.supabase,
      pricing.items.map((i) => ({ fechas: i.highlight_home_dates })),
    );
    if (cupoConflict) return json({ error: cupoLimitMessage(cupoConflict) }, 400);

    // Tope por comercio: una sola destacada en Inicio y una sola para Instagram
    // por día. Se valida antes de cobrar (la base lo vuelve a exigir por si otra
    // compra se adelanta entre este chequeo y el pago).
    const comercioConflict = await findComercioConflict(
      locals.supabase,
      pricing.items.map((i) => ({
        id_promo: i.promo_id,
        id_comercio: comercioDePromo.get(i.promo_id) ?? '',
        destacar_fechas: i.highlight_home_dates,
        instagram_fechas: i.highlight_instagram_dates,
      })),
    );
    if (comercioConflict) return json({ error: comercioConflictMessage(comercioConflict) }, 400);

    total = pricing.total;
    subtotal = pricing.subtotal;
    descuento = pricing.discount;
    orderItemsPayload = buildOrderItemsPayload(pricing, adicionales);

    if (orderItemsPayload.reduce((acc, it) => acc + it.subtotal, 0) !== subtotal) {
      return json({ error: 'No se pudo calcular el total de la orden.' }, 500);
    }

    mpTitle =
      items.length > 1 ? `PromosApp — ${items.length} publicaciones` : 'PromosApp — Publicación de promo';
  }

  if (total <= 0) {
    return json(
      { error: 'El total es $0. Con Plan Pro y sin upsells, usá /api/checkout/activate-free en vez de esto.' },
      400,
    );
  }

  const { data: order, error: orderError } = await service
    .from('orden')
    .insert({
      id_vendedor: seller.owner_id,
      estado: 'PENDING', dias_plan_comercial:diasPlan,
      subtotal,
      descuento,
      total,
    })
    .select()
    .single();
  if (orderError) return json({ error: orderError.message }, 500);

  const { error: itemsError } = await service.from('orden_item').insert(
    orderItemsPayload.map((it) => ({
      id_orden: order.id,
      cantidad: it.cantidad,
      precio_unitario: it.unit_price,
      subtotal: it.subtotal,
      id_promo: it.promo_id,
      id_adicional: it.id_adicional,
      id_plan: it.id_plan,
      descripcion: it.item_type,
      fechas: it.fechas,
      dias: it.dias,
    })),
  );
  if (itemsError) {
    // La orden sin sus ítems no es pagable: se da de baja para no dejar basura.
    await service.from('orden').delete().eq('id', order.id);
    return json({ error: itemsError.message }, 500);
  }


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

    return json({ init_point: getCheckoutUrl(preference), order_id: order.id });
  } catch (err: any) {
    return json({ error: err.message ?? 'Error creando la preferencia de pago en Mercado Pago' }, 500);
  }
};