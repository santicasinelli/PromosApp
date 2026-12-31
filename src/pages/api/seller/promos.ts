import type { APIRoute } from 'astro';
import { NO_CACHE_HEADERS } from '../../../lib/cache';
import { getOwnSeller, ESTADOS_PROMO_ACTIVA } from '../../../lib/sellerAuth';
import { normalizarCanal } from '../../../lib/promos';
import { catalogType } from '../../../lib/productCatalog';
import { maxActivePromos } from '../../../lib/pricing';
import { loadPriceCatalog, loadPublicationPlanIds } from '../../../lib/priceCatalog';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
  });

// Los embeds van sin espacios en el anidado: `promo_filtro ( filtros ( slug ) )`
// hace fallar el parse de select de PostgREST con PGRST100.
const SELLER_PROMO_FIELDS = `
  id, nombre, descripcion, precio, precio_anterior, estado,
  id_categoria, categoria_slug, subcategoria_slug,
  id_oferta, oferta_personalizada, exclusiva, canal, created_at,
  comercio(online),
  promo_imagen ( path, orden ),
  promo_filtro(filtros(slug)),
  promo_publicacion ( fechas, inicio, fin, estado )
`;

function withImageUrl(row: any) {
  const images = [...(row.promo_imagen ?? [])].sort((a: any, b: any) => a.orden - b.orden);
  const { promo_imagen, promo_publicacion, promo_filtro, comercio, ...rest } = row;
  const activePub = (promo_publicacion ?? [])
    .filter((pp: any) => pp.estado === 'ACTIVE' || pp.estado === 'CONFIRMED')
    .sort((a: any, b: any) => new Date(b.created_at ?? b.inicio).getTime() - new Date(a.created_at ?? a.inicio).getTime())[0];
  return {
    ...rest,
    image_url: images[0]?.path ?? null,
    comercio_online: !!comercio?.online,
    filtros_manuales: (promo_filtro ?? [])
      .map((pf: any) => pf.filtros?.slug)
      .filter((s: string | null): s is string => !!s),
    fechas: activePub?.fechas ?? null,
    pub_inicio: activePub?.inicio ?? null,
    pub_fin: activePub?.fin ?? null,
  };
}

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);

  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return json({ error: 'No tenés un comercio registrado' }, 404);

  const [{ data, error }, catalog, planByDays] = await Promise.all([
    locals.supabase
      .from('promo')
      .select(SELLER_PROMO_FIELDS)
      .eq('id_comercio', seller.id)
      .order('created_at', { ascending: false }),
    loadPriceCatalog().catch(() => null),
    loadPublicationPlanIds().catch(() => new Map()),
  ]);

  if (error) return json({ error: error.message }, 500);
  const promos = (data ?? []).map(withImageUrl);

  // Cupo de promos activas del plan, para que el frontend pueda avisar antes de
  // llegar al checkout (la validación real vive en los endpoints de checkout).
  const maxActivas = maxActivePromos(seller.is_pro);

  return json({
    seller,
    promos,
    pricing: {
      catalog: catalog ?? null,
      planByDays: Array.from(planByDays.entries()).map(([d, id]) => ({ duracion_dias: d, id })),
    },
    limites: {
      max_activas: maxActivas,
      activas: promos.filter((p: any) =>
        (ESTADOS_PROMO_ACTIVA as readonly string[]).includes(p.estado),
      ).length,
    },
  });
};

export const POST: APIRoute = async ({ locals, request }) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);

  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return json({ error: 'No tenés un comercio registrado' }, 404);

  const body = await request.json();

  // Un comercio online solo puede tener promos `online` (ver trigger
  // `promo_validar_canal`). Normalizar a `enlocal` a ciegas lo haria fallar,
  // asi que se resuelve el canal segun el tipo de comercio.
  const canal = seller.online ? 'online' : normalizarCanal(body.canal);

  // Si el alta ya trae categoría y subcategoría, tienen que formar un par
  // válido del catálogo. El borrador normal se crea sin ellas hasta que el
  // vendedor las elige en el paso 5 del editor.
  let categoria_slug: string | null = null;
  let subcategoria_slug: string | null = null;
  if (body.categoria_slug != null || body.subcategoria_slug != null) {
    const pair = catalogType(body.categoria_slug, body.subcategoria_slug);
    if (!pair) return json({ error: 'Elegí una categoría y una subcategoría válidas.' }, 400);
    categoria_slug = pair.group.slug;
    subcategoria_slug = pair.item.slug;
  }

  // Toda promo nueva nace como borrador (flujo 7: "Autoguardado en Borradores").
  // `estado` no se manda: la columna tiene DEFAULT 'DRAFT' (ver migración de alineación).
  const { data, error } = await locals.supabase
    .from('promo')
    .insert({
      id_comercio: seller.id,
      nombre: body.nombre ?? body.title ?? 'Nueva promoción',
      descripcion: body.descripcion ?? body.description ?? null,
      categoria_slug,
      subcategoria_slug,
      precio: body.precio ?? null,
      precio_anterior: body.precio_anterior ?? body.original_price ?? null,
      exclusiva: !!body.exclusiva,
      canal,
    })
    .select(SELLER_PROMO_FIELDS)
    .single();

  if (error) return json({ error: error.message }, 500);
  return json({ promo: withImageUrl(data) }, 201);
};
