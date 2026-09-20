import type { SupabaseClient } from '@supabase/supabase-js';

export interface PromoCardData {
  id: string;
  title: string;
  image_url: string | null;
  original_price: number | null;
  promo_price: number | null;
  is_gold: boolean;
  seller: {
    id: string;
    business_name: string;
    city: string;
    address?: string;
  };
  distance_m?: number;
}

export interface CategoryData {
  id: string;
  nombre: string;
  image_url: string | null;
}

export async function getCategories(supabase: SupabaseClient): Promise<CategoryData[]> {
  const { data, error } = await supabase
    .from('categoria')
    .select('id, nombre, imagen')
    .order('orden');
  if (error) throw error;
  return (data ?? []).map((c) => {
    const { data: urlData } = c.imagen ? supabase.storage.from('categorias').getPublicUrl(c.imagen) : { data: null };
    return { id: c.id, nombre: c.nombre, image_url: urlData?.publicUrl ?? null };
  });
}

/** Forma de una fila `promo` traída con embeds de PostgREST (ver favorites.ts
 * y comercio/[id].astro), usada porque no hay un RPC dedicado para esos dos
 * casos (favoritas de un usuario / listado de promos de un comercio puntual). */
export interface EmbeddedPromoRow {
  id: string;
  nombre: string;
  precio: number | null;
  comercio: {
    id: string;
    nombre: string;
    direccion?: { ciudad?: { nombre: string } | null } | null;
  };
  promo_imagen?: { path: string; orden: number }[] | null;
  promo_publicacion?: { destacar: boolean; publicar_instagram: boolean }[] | null;
}

export function mapEmbeddedPromo(row: EmbeddedPromoRow): PromoCardData {
  const images = [...(row.promo_imagen ?? [])].sort((a, b) => a.orden - b.orden);
  const publicacion = row.promo_publicacion?.[0];

  return {
    id: row.id,
    title: row.nombre,
    image_url: images[0]?.path ?? null,
    original_price: null,
    promo_price: row.precio,
    is_gold: !!(publicacion?.destacar && publicacion?.publicar_instagram),
    seller: {
      id: row.comercio.id,
      business_name: row.comercio.nombre,
      city: row.comercio.direccion?.ciudad?.nombre ?? '',
    },
  };
}

/**
 * Trae las 4 secciones "estáticas" de la Home (exclusivas, destacadas, más
 * cercanas y todas) en una sola llamada al RPC `listar_promos_home`, que ya
 * hace todo el trabajo de joins (promo -> comercio -> direccion -> ciudad,
 * categoria, oferta, promo_imagen, promo_publicacion) del lado de la base.
 * Se llama desde src/pages/api/promos.ts; ese endpoint es quien setea los
 * headers de Cache-Control (ver src/lib/cache.ts) porque el resultado es
 * público y no depende del usuario logueado.
 */
export async function getHomeSections(
  supabase: SupabaseClient,
  opts: { city: string; lat?: number; lon?: number },
) {
  const { city, lat, lon } = opts;

  const { data, error } = await supabase.rpc('listar_promos_home', {
    p_ciudad: city,
    p_lat: lat ?? null,
    p_lon: lon ?? null,
    p_radius_m: 5000,
    p_limite: 24,
  });
  if (error) throw error;

  const rows = (data ?? []) as (PromoCardData & { section: string })[];

  const bySection = (section: string) =>
    rows.filter((r) => r.section === section).map(({ section: _s, ...rest }) => rest);

  return {
    exclusive: bySection('exclusive'),
    featured: bySection('featured'),
    nearby: bySection('nearby'),
    all: bySection('all'),
  };
}
