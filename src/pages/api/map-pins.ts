import type { APIRoute } from 'astro';
import { NO_CACHE_HEADERS, publicCacheHeaders } from '../../lib/cache';
import { logoUrl, type PromoCardData } from '../../lib/promos';

export const GET: APIRoute = async ({ url, locals }) => {
  const city = url.searchParams.get('ciudad');
  if (!city) {
    return new Response(JSON.stringify({ error: 'Falta el parámetro ciudad' }), { status: 400 });
  }

  const lat = Number.parseFloat(url.searchParams.get('lat') ?? '');
  const lon = Number.parseFloat(url.searchParams.get('lon') ?? '');
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lon);

  // PostgREST corta cada respuesta en 1000 filas (max-rows del proyecto). Un
  // comercio como Monarca puede superar ese número por sí solo, así que se
  // pagina con offset/limit hasta traer todas: si no, el mapa perdería promos
  // (y comercios enteros) y los contadores/filtros quedarían incompletos.
  const PAGE_SIZE = 1000;
  const loadPaged = async (
    rpc: 'map_promos' | 'promosapp_card_base',
    args: Record<string, unknown>,
  ) => {
    const rows: any[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await locals.supabase
        .rpc(rpc, args)
        .range(from, from + PAGE_SIZE - 1);
      if (error) return { data: null, error };
      const batch = (data ?? []) as any[];
      rows.push(...batch);
      if (batch.length < PAGE_SIZE) return { data: rows, error: null };
    }
  };

  // Los pins (map_promos) traen lo justo para dibujar el marcador; la card
  // completa (`promosapp_card_base`) trae imagen, precios, descripción y logo,
  // que es lo que necesita el Drawer al abrir la promo desde el mapa.
  const [{ data: pins, error }, { data: cards }] = await Promise.all([
    loadPaged('map_promos', { target_city: city }),
    loadPaged('promosapp_card_base', {
      p_ciudad: city,
      p_lat: hasCoords ? lat : null,
      p_lon: hasCoords ? lon : null,
    }),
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

  const enriched = (pins ?? []).map((pin: any) => {
    const card = cardById.get(pin.id) ?? null;
    const logo = pin.logo_path
      ? logoUrl(locals.supabase, pin.logo_path)
      : (card?.seller?.logo_url ?? null);
    return {
      ...pin,
      // El pin muestra el logo del comercio (no el ícono de la categoría).
      logo_url: logo,
      // La card puede faltar (p. ej. promo recién publicada sin categoría, que
      // `map_promos` filtra por INNER JOIN): el pin cae a sus propios datos.
      promo: card,
    };
  });

  return new Response(JSON.stringify(enriched), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      ...(hasCoords ? NO_CACHE_HEADERS : publicCacheHeaders()),
    },
  });
};
