import type { SupabaseClient } from '@supabase/supabase-js';

export interface PromoCardData {
  id: string;
  title: string;
  image_url: string | null;
  original_price: number | null;
  promo_price: number | null;
  is_gold: boolean;
  /** La promo es exclusiva de la app: la card muestra el logo de exclusiva
   * sobre la foto. Viene de `promo.exclusiva` (no de la sección de la Home:
   * la misma promo se muestra también en "todas", en la búsqueda, etc.). */
  exclusiva?: boolean;
  offer_label?: string | null;
  description?: string | null;
  seller: {
    id: string;
    business_name: string;
    city: string;
    address?: string;
    /** El comercio es solo online (no tiene local físico ni dirección). No debe
     * mostrar distancia ni links al mapa. Viene de `comercio.online` (ver
     * `promosapp_card_base` y `mapEmbeddedPromo`). */
    online?: boolean;
    /** Path del logo en el bucket `logos`, tal como lo arma
     * `promosapp_card_base`. La base no puede devolver la URL pública (no
     * conoce la URL del proyecto ni la key), así que la resuelve el front. */
    logo_path?: string | null;
    /** URL pública del logo, ya resuelta en el servidor. La card la muestra
     * chiquito a la izquierda del nombre del comercio. */
    logo_url?: string | null;
  };
  distance_m?: number;
}

export interface CategoryData {
  id: string;
  nombre: string;
  image_url: string | null;
}

export interface FilterData {
  id: string;
  nombre: string;
  slug: string;
  icono: string | null;
  orden: number;
}

/** Filtros que se calculan contra la ubicación del usuario, no contra la promo.
 * Por eso no se materializan en `promo_filtro`: el RPC los resuelve con la
 * distancia que le pasa el cliente. */
export const FILTROS_GEOLOCALIZADOS = new Set(['cercatuyo']);

/** Rango por defecto de "Cerca tuyo", en metros. */
export const RADIO_CERCA_TUYO_M = 5000;

/** Canales de venta de una promo. Es el enum `public.promo_canal`. Un comercio
 * online solo admite 'online'; uno con local físico admite los tres. */
export type PromoCanal = 'enlocal' | 'online' | 'ambas';

export const CANALES: { value: PromoCanal; label: string; hint: string }[] = [
  { value: 'enlocal', label: 'En local', hint: 'El cliente tiene que ir al local.' },
  { value: 'online', label: 'Online', hint: 'Se redime por la web.' },
  { value: 'ambas', label: 'Ambas', hint: 'El cliente elige cómo redimirla.' },
];

/** Filtros que elige el vendedor, a mano, desde el editor. Todos los demás
 * (`exclusivas`, `enlocal`, `online`, `destacadas`, `nuevas`, `vencepronto`)
 * los mantienen triggers y el cliente no los puede escribir. */
export const FILTROS_MANUALES = ['enefectivo', 'contarjeta'] as const;

export type FiltroManual = (typeof FILTROS_MANUALES)[number];

export const MEDIOS_PAGO: { value: FiltroManual; label: string }[] = [
  { value: 'enefectivo', label: 'En efectivo (o transferencia)' },
  { value: 'contarjeta', label: 'Con tarjeta (u otro método bancario)' },
];

/** Corta cualquier lista de slugs a los que el vendedor puede escribir. Evita
 * que un cliente malicioso (o un bug) pida guardar `exclusivas` o
 * `destacadas` a mano y desincronice lo que mantienen los triggers. */
export function soloFiltrosManuales(slugs: unknown): FiltroManual[] {
  if (!Array.isArray(slugs)) return [];
  return slugs.filter((s): s is FiltroManual =>
    typeof s === 'string' && (FILTROS_MANUALES as readonly string[]).includes(s)
  );
}

export function normalizarCanal(valor: unknown): PromoCanal {
  return valor === 'online' || valor === 'ambas' || valor === 'enlocal' ? valor : 'enlocal';
}

export async function getFilters(supabase: SupabaseClient): Promise<FilterData[]> {
  const { data, error } = await supabase
    .from('filtros')
    .select('id, nombre, slug, icono, orden')
    .eq('activo', true)
    .order('orden');
  if (error) throw error;
  return (data ?? []) as FilterData[];
}

export function filterIconUrl(supabase: SupabaseClient, icono: string | null): string | null {
  if (!icono) return null;
  return supabase.storage.from('filtros').getPublicUrl(icono).data.publicUrl;
}

/** Bucket de Storage con los logos de los comercios (los sube el vendedor en
 * el onboarding, ver SellerOnboardingWizard). */
export const LOGOS_BUCKET = 'logos';

/** Path de un logo -> URL pública. No hace request: `getPublicUrl` solo arma la
 * URL. Tolera que el path ya sea una URL absoluta. */
export function logoUrl(supabase: SupabaseClient, path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return supabase.storage.from(LOGOS_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Le resuelve `seller.logo_url` a las filas que vienen de un RPC, que solo
 * traen el path. Devuelve filas nuevas, no muta las originales. */
export function withSellerLogo<T extends PromoCardData>(supabase: SupabaseClient, rows: T[]): T[] {
  return rows.map((row) =>
    row.seller?.logo_path && !row.seller.logo_url
      ? { ...row, seller: { ...row.seller, logo_url: logoUrl(supabase, row.seller.logo_path) } }
      : row
  );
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
  descripcion: string | null;
  precio: number | null;
  precio_anterior: number | null;
  exclusiva: boolean;
  oferta_personalizada: string | null;
  oferta: { nombre: string } | null;
  comercio: {
    id: string;
    nombre: string;
    logo_path?: string | null;
    online?: boolean;
    direccion?: { ciudad?: { nombre: string } | null } | null;
  };
  promo_imagen?: { path: string; orden: number }[] | null;
  promo_publicacion?: { destacar: boolean; publicar_instagram: boolean }[] | null;
}

export function mapEmbeddedPromo(row: EmbeddedPromoRow, supabase: SupabaseClient): PromoCardData {
  const images = [...(row.promo_imagen ?? [])].sort((a, b) => a.orden - b.orden);
  const publicacion = row.promo_publicacion?.[0];
  const offerLabel = row.oferta_personalizada?.trim() || row.oferta?.nombre?.trim() || null;

  return {
    id: row.id,
    title: row.nombre,
    image_url: images[0]?.path ?? null,
    original_price: row.precio_anterior,
    promo_price: row.precio,
    is_gold: !!(publicacion?.destacar && publicacion?.publicar_instagram),
    exclusiva: !!row.exclusiva,
    offer_label: offerLabel,
    description: row.descripcion?.trim() || null,
    seller: {
      id: row.comercio.id,
      business_name: row.comercio.nombre,
      city: row.comercio.direccion?.ciudad?.nombre ?? '',
      online: !!row.comercio.online,
      logo_path: row.comercio.logo_path ?? null,
      logo_url: logoUrl(supabase, row.comercio.logo_path),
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

  const rows = withSellerLogo(supabase, (data ?? []) as (PromoCardData & { section: string })[]);

  const bySection = (section: string) =>
    rows.filter((r) => r.section === section).map(({ section: _s, ...rest }) => rest);

  return {
    exclusive: bySection('exclusive'),
    featured: bySection('featured'),
    nearby: bySection('nearby'),
    all: bySection('all'),
  };
}
