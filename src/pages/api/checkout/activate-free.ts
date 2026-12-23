import {
  getOwnSeller,
  countActivePromos,
  getSellerComercioIds,
} from '../../../lib/sellerAuth';
import { priceCart, activePromosLimitMessage, maxActivePromos, type CartItemInput } from '../../../lib/pricing';
import { getSupabaseServiceClient } from '../../../lib/supabaseServer';
import { loadPriceCatalog } from '../../../lib/priceCatalog';
import {validarCarrito,limiteComercial,calendarioValido} from '../../../lib/controlVenta'
import { findCupoConflict, cupoLimitMessage, findComercioConflict, comercioConflictMessage } from '../../../lib/cupos';
import { ventanaPublicacion } from '../../../lib/promos';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

export const POST = async ({ request, locals }: any) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);
  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return json({ error: 'No tenés un comercio registrado' }, 404);
  if (!seller.is_pro) {
    return json({ error: 'Esta acción es solo para vendedores con Plan Pro activo' }, 403);
  }

  const items: CartItemInput[] = (await request.json())?.items ?? [];
  if (!calendarioValido(items))return json({error:'Revisá las fechas y la duración del carrito'},400)

  for (const item of items) {
    const allDates = item.blocks.flatMap((b) => b.dates);
    if (allDates.length === 0) {
      return json({ error: `La promo ${item.promo_id} no tiene días de publicación seleccionados.` }, 400);
    }
  }

  // Con Pro y sin upsells el total da 0; los días publicados siguen teniendo
  // precio de catálogo (990/830/670 por día), solo que no se cobran.
  const catalog = await loadPriceCatalog();
  const pricing = priceCart(items, catalog, true);
  if (pricing.total !== 0) {
    return json({ error: 'Este carrito tiene costo (upsells). Usá /api/checkout/create-preference.' }, 400);
  }

  const comercioIds = await getSellerComercioIds(locals.supabase, seller.owner_id);

  // La categoría es obligatoria: sin ella la promo no aparece en el mapa
  // (map_promos hace INNER JOIN con categoria). Se valida acá, antes de publicar.
  const { data: cartPromos } = await locals.supabase
    .from('promo')
    .select('id, campania,aprobada,bloqueada,precio,precio_anterior,id_categoria, id_comercio, promo_imagen ( path )')
    .in('id_comercio', comercioIds)
    .in('id', items.map((i) => i.promo_id));
    const fallo=validarCarrito(cartPromos,items)
    if(fallo)return json({error:fallo},400)
  if ((cartPromos ?? []).some((p: any) => !p.id_categoria)) {
    return json({ error: 'Elegí una categoría antes de publicar la promo.' }, 400);
  }

  // La imagen también es obligatoria: es la foto de la tarjeta y del detalle.
  if ((cartPromos ?? []).some((p: any) => !(p.promo_imagen ?? []).length)) {
    return json({ error: 'Subí una imagen antes de publicar la promo.' }, 400);
  }
  const comercioDePromo = new Map<string,string>((cartPromos ?? []).map((p: any) => [p.id, p.id_comercio]));

  const limit = await limiteComercial(seller.is_pro);
  const activeCount = await countActivePromos(locals.supabase, comercioIds);
  if (activeCount + items.length > limit) {
    return json(
      {
        error: activePromosLimitMessage(limit, true),
        limite: { max_activas: limit, activas: activeCount, a_publicar: items.length },
      },
      400,
    );
  }

  // Look up the seller's active Pro subscription
  const { data: activeSub } = await locals.supabase
    .from('suscripcion')
    .select('id')
    .eq('id_vendedor', seller.owner_id)
    .eq('estado', 'ACTIVE')
    .order('inicio', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!activeSub) {
    return json({ error: 'No tenés una suscripción Pro activa para publicar.' }, 403);
  }

  const now = new Date().toISOString();

  // El cambio de estado PUBLISHED/ACTIVO/FINALIZADO está bloqueado para el rol
  // `authenticated` (trigger trg_validar_transicion_estado_promo). Toda la
  // escritura de activación va por el cliente service-role, igual que el webhook.
  const service = getSupabaseServiceClient();
  const pricedByPromo = new Map(pricing.items.map((i) => [i.promo_id, i]));

  // Cupo diario de "Destacar en Inicio" (Instagram no tiene tope diario): se
  // valida antes de publicar. El trigger de la base también lo exige, así que un
  // día lleno no llega a insertarse.
  const cupoConflict = await findCupoConflict(
    service,
    pricing.items.map((i) => ({ fechas: i.highlight_home_dates })),
  );
  if (cupoConflict) return json({ error: cupoLimitMessage(cupoConflict) }, 400);

  // Tope por comercio: una sola destacada en Inicio y una sola para Instagram
  // por día. La base también lo exige; acá se avisa antes de publicar.
  const comercioConflict = await findComercioConflict(
    service,
    pricing.items.map((i) => ({
      id_promo: i.promo_id,
      id_comercio: comercioDePromo.get(i.promo_id) ?? '',
      destacar_fechas: i.highlight_home_dates,
      instagram_fechas: i.highlight_instagram_dates,
    })),
  );
  if (comercioConflict) return json({ error: comercioConflictMessage(comercioConflict) }, 400);

  for (const item of items) {
    const priced = pricedByPromo.get(item.promo_id);
    const allDates = [...new Set(item.blocks.flatMap((b) => b.dates))].sort();
    if (!priced || allDates.length === 0) continue;

    // De 00:00 ART del primer día a 00:00 ART del día siguiente al último:
    // con medianoche UTC el día terminaba a las 21:00 ART.
    const { inicio, fin } = ventanaPublicacion(allDates);

    const hasHome = priced.highlight_home;
    const hasInstagram = priced.highlight_instagram;

    // Los días que consumen cupo son los elegidos por el vendedor para cada
    // adicional (pueden ser un subconjunto de los días publicados).
    const destacarFechas = hasHome ? priced.highlight_home_dates : [];
    const instagramFechas = hasInstagram ? priced.highlight_instagram_dates : [];

    const { error: promoError } = await service
      .from('promo')
      .update({ estado: 'PUBLISHED', updated_at: now })
      .eq('id', item.promo_id)
      .in('id_comercio', comercioIds);
    if (promoError) {
      return json({ error: promoError.message }, 500);
    }

    // Publicación financiada por Plan Pro: `id_suscripcion` y nunca
    // `id_plan_publicacion` (README 12.1, regla de origen).
    const { error: pubError } = await service.from('promo_publicacion').insert({
      id_promo: item.promo_id,
      id_suscripcion: activeSub.id,
      inicio,
      fin,
      fechas: allDates,
      destacar: hasHome,
      publicar_instagram: hasInstagram,
      destacar_fechas: destacarFechas,
      instagram_fechas: instagramFechas,
      precio_base: 0,
      precio_adicionales: 0,
      precio_total: 0,
      estado: 'CONFIRMED',
    });
    if (pubError) {
      return json({ error: pubError.message }, 500);
    }
  }

  return json({ ok: true });
};