import { getOwnSeller } from '../../../lib/sellerAuth';
import { priceCart, PRO_MAX_ACTIVE_PROMOS, type CartItemInput } from '../../../lib/pricing';
import { getSupabaseServiceClient } from '../../../lib/supabaseServer';
import { loadPriceCatalog } from '../../../lib/priceCatalog';
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
  if (!locals.user) return json({ error: 'No autenticado' }, 401);
  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return json({ error: 'No tenés un comercio registrado' }, 404);
  if (!seller.is_pro) {
    return json({ error: 'Esta acción es solo para vendedores con Plan Pro activo' }, 403);
  }
  const items: CartItemInput[] = (await request.json())?.items ?? [];
  if (items.length === 0) return json({ error: 'El carrito está vacío' }, 400);
  for (const item of items) {
    const allDates = item.blocks.flatMap((b) => b.dates);
    if (allDates.length === 0) {
      return json({ error: `La promo ${item.promo_id} no tiene días de publicación seleccionados.` }, 400);
    }
  }
  const catalog = await loadPriceCatalog();
  const pricing = priceCart(items, catalog, true);
  if (pricing.total !== 0) {
    return json({ error: 'Este carrito tiene costo (upsells). Usá /api/checkout/create-preference.' }, 400);
  }
  const { data: comercios } = await locals.supabase
    .from('comercio')
    .select('id')
    .eq('id_vendedor', seller.owner_id);
  const comercioIds = (comercios ?? []).map(c => c.id);
  const { count } = await locals.supabase
    .from('promo')
    .select('id', { count: 'exact', head: true })
    .in('id_comercio', comercioIds)
    .in('estado', ['PUBLISHED', 'ACTIVE']);
  if ((count ?? 0) + items.length > PRO_MAX_ACTIVE_PROMOS) {
    return json(
      { error: `Con Plan Pro podés tener hasta ${PRO_MAX_ACTIVE_PROMOS} promos activas al mismo tiempo.` },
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
  const now = new Date().toISOString();
  // El cambio de estado PUBLICADO/ACTIVO/FINALIZADO está bloqueado para el rol
  // `authenticated` (trigger trg_validar_transicion_estado_promo). Toda la
  // escritura de activación va por el cliente service-role, igual que el webhook.
  const service = getSupabaseServiceClient();
  for (const item of pricing.items) {
    await service
      .from('promo')
      .update({
        estado: 'PUBLISHED',
        updated_at: now,
      })
      .eq('id', item.promo_id)
      .in('id_comercio', comercioIds);
    const allDates = [...new Set(item.blocks.flatMap((b) => b.dates))].sort();
    if (allDates.length === 0) continue;
    const inicio = allDates[0] + 'T00:00:00Z';
    const lastDate = allDates[allDates.length - 1];
    const finDate = new Date(lastDate + 'T00:00:00');
    finDate.setDate(finDate.getDate() + 1);
    const fin = finDate.toISOString();
    const hasHome = item.highlight_home;
    const hasInstagram = item.highlight_instagram;
    const homeDates = (item as any).highlight_home_dates ?? (hasHome ? allDates : []);
    const igDates = (item as any).highlight_instagram_dates ?? (hasInstagram ? allDates : []);
    await service.from('promo_publicacion').insert({
      id_promo: item.promo_id,
      id_suscripcion: activeSub?.id ?? null,
      inicio,
      fin,
      fechas: allDates,
      destacar: hasHome,
      publicar_instagram: hasInstagram,
      precio_base: 0,
      precio_total: 0,
      estado: 'CONFIRMED',
    });
  }
  return json({ ok: true });
