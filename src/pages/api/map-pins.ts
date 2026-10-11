import type { APIRoute } from 'astro';
import { publicCacheHeaders } from '../../lib/cache';
import { logoUrl, type PromoCardData } from '../../lib/promos';

export const GET: APIRoute = async ({ url, locals }) => {
  const city = url.searchParams.get('ciudad');
  if (!city) {
    return new Response(JSON.stringify({ error: 'Falta el parámetro ciudad' }), { status: 400 });
  }

  // Los pins (map_promos) traen lo justo para dibujar el marcador; la card
  // completa (`promosapp_card_base`) trae imagen, precios, descripción y logo,
  // que es lo que necesita el Drawer al abrir la promo desde el mapa.
  const [{ data: pins, error }, { data: cards }] = await Promise.all([
    locals.supabase.rpc('map_promos', { target_city: city }),
    locals.supabase.rpc('promosapp_card_base', { p_ciudad: city }),
  ]);
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  const cardById = new Map<string, PromoCardData & { distance_m?: number }>();
  for (const card of (cards ?? []) as PromoCardData[]) {
    const logo = card.seller?.logo_path;
    cardById.set(card.id, {
      ...card,
      seller: logo && !card.seller.logo_url
        ? { ...card.seller, logo_url: logoUrl(locals.supabase, logo) }
        : card.seller,
    });
  }

  const enriched = (pins ?? []).map((pin: any) => ({
    ...pin,
    // La card puede faltar (p. ej. promo recién publicada sin categoría, que
    // `map_promos` filtra por INNER JOIN): el pin cae a sus propios datos.
    promo: cardById.get(pin.id) ?? null,
  }));

  return new Response(JSON.stringify(enriched), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...publicCacheHeaders() },
  });
};
