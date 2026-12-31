import type { SupabaseClient } from '@supabase/supabase-js';
import {
  addressLine,
  mapComercioDirecciones,
  type ComercioDireccionRow,
  type SellerAddress,
} from './commerceAddresses';

/**
 * Días en que vale una promo (opcional).
 *   * `semana`: se repite cada semana; `dias` trae días ISO (1 = lunes … 7 = domingo).
 *   * `fechas`: fechas puntuales ('YYYY-MM-DD').
 * `null` (o ausente) significa que la promo vale todos los días.
 */
export type DiasValidos =
  | { modo: 'semana'; dias: number[] }
  | { modo: 'fechas'; fechas: string[] }
  | null;

/** Días de la semana en orden ISO (1 = lunes … 7 = domingo). `letra` es como se
 * muestra en el editor y en el drawer ("L M M J V S D"), `nombre` es el nombre
 * completo (tooltip / lectores de pantalla) y `corto` el texto de siempre. */
export const DIAS_SEMANA: { value: number; letra: string; nombre: string; corto: string }[] = [
  { value: 1, letra: 'L', nombre: 'Lunes', corto: 'Lun' },
  { value: 2, letra: 'M', nombre: 'Martes', corto: 'Mar' },
  { value: 3, letra: 'M', nombre: 'Miércoles', corto: 'Mié' },
  { value: 4, letra: 'J', nombre: 'Jueves', corto: 'Jue' },
  { value: 5, letra: 'V', nombre: 'Viernes', corto: 'Vie' },
  { value: 6, letra: 'S', nombre: 'Sábado', corto: 'Sáb' },
  { value: 7, letra: 'D', nombre: 'Domingo', corto: 'Dom' },
];

/** Texto corto de "Días válidos" para el drawer. `null`/vacío = todos los días. */
export function formatDiasValidos(dv: DiasValidos | undefined | null): string {
  if (!dv) return 'Todos los días';

  if (dv.modo === 'semana') {
    const dias = [...new Set(dv.dias)].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b);
    if (dias.length === 0 || dias.length === 7) return 'Todos los días';
    if (dias.join(',') === '1,2,3,4,5') return 'Lunes a viernes';
    if (dias.join(',') === '6,7') return 'Sábado y domingo';
    return DIAS_SEMANA.filter((d) => dias.includes(d.value)).map((d) => d.corto).join(', ');
  }

  const fechas = fechasDiasValidos(dv);
  return fechas ? fechas.join(', ') : 'Todos los días';
}

/**
 * Fechas puntuales ya formateadas para mostrar (`20/10`), ordenadas y sin
 * repetidas; `null` si la promo no está en modo `fechas` o no eligió ninguna.
 * El drawer las pinta en rojo, así que las necesita sueltas.
 */
export function fechasDiasValidos(dv: DiasValidos | undefined | null): string[] | null {
  if (!dv || dv.modo !== 'fechas') return null;
  const fechas = [...new Set(dv.fechas)].sort();
  if (fechas.length === 0) return null;
  return fechas.map((f) => {
    const [, m, d] = f.split('-');
    return `${Number(d)}/${Number(m)}`;
  });
}

/**
 * Estado de cada día de la semana para la tira `L M M J V S D` del drawer.
 * Devuelve los 7 días con `valido` según la promo, o `null` si la promo no
 * está en modo `semana` (fechas puntuales o todos los días): ahí la tira no
 * aplica y se sigue mostrando el texto de `formatDiasValidos`.
 */
export function estadoDiasSemana(
  dv: DiasValidos | undefined | null,
): { value: number; letra: string; nombre: string; valido: boolean }[] | null {
  if (!dv || dv.modo !== 'semana') return null;
  const dias = new Set(dv.dias);
  return DIAS_SEMANA.map((d) => ({ ...d, valido: dias.has(d.value) }));
}

/**
 * Arma un `DiasValidos` a partir de las tres columnas de `promo`
 * (`dias_modo`, `dias_semana`, `dias_fechas`). Devuelve `null` (todos los
 * días) cuando falta la forma o el modo no es válido, en vez de dejar la promo
 * con un estado incoherente.
 */
export function diasValidosDesdeColumnas(
  modo: unknown,
  semana: unknown,
  fechas: unknown,
): DiasValidos {
  if (modo === 'semana' && Array.isArray(semana) && semana.length > 0) {
    const dias = (semana as (number | string)[]).map(Number).filter((d) => d >= 1 && d <= 7);
    return dias.length ? { modo: 'semana', dias } : null;
  }
  if (modo === 'fechas' && Array.isArray(fechas) && fechas.length > 0) {
    return { modo: 'fechas', fechas: (fechas as string[]).map(String) };
  }
  return null;
}

export interface PromoCardData {
  /** Fin real de la publicación, con zona horaria. */
  vence?: string | null;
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
  /** Días en que vale la promo. Ausente/null = todos los días. */
  dias_validos?: DiasValidos;
  offer_label?: string | null;
  description?: string | null;
  seller: {
    id: string;
    business_name: string;
    city: string;
    address?: string;
    /** Todas las direcciones del comercio (la primera es la principal). */
    addresses?: SellerAddress[];
    /** Dirección más cercana al usuario (si hay coordenadas). */
    nearest_address?: SellerAddress | null;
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

/** Bucket de Storage con los banners de los comercios para la Home. */
export const COMMERCE_BANNERS_BUCKET = 'comercio-banners';

/** Path de un banner -> URL pública. Acepta URLs absolutas y paths locales `/...`. */
export function bannerUrl(supabase: SupabaseClient, path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^(https?:)?\/\//i.test(path) || path.startsWith('/')) return path;
  return supabase.storage.from(COMMERCE_BANNERS_BUCKET).getPublicUrl(path).data.publicUrl;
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
    direcciones?: ComercioDireccionRow[] | null;
  };
  promo_imagen?: { path: string; orden: number }[] | null;
  promo_publicacion?: { inicio: string; fin: string; estado: string; destacar: boolean; publicar_instagram: boolean }[] | null;
  dias_modo?: string | null;
  dias_semana?: number[] | null;
  dias_fechas?: string[] | null;
}

export function mapEmbeddedPromo(row: EmbeddedPromoRow, supabase: SupabaseClient): PromoCardData {
  const images = [...(row.promo_imagen ?? [])].sort((a, b) => a.orden - b.orden);
  const now = Date.now();
  const publications = (row.promo_publicacion ?? [])
    .filter(p => p.estado === 'ACTIVE' || p.estado === 'CONFIRMED')
    .sort((a, b) => Date.parse(b.inicio) - Date.parse(a.inicio));
  const publicacion = publications.find(p => Date.parse(p.inicio) <= now && Date.parse(p.fin) > now)
    ?? publications.find(p => Date.parse(p.inicio) <= now) ?? publications[0];
  const offerLabel = row.oferta_personalizada?.trim() || row.oferta?.nombre?.trim() || null;
  const addresses = mapComercioDirecciones(row.comercio.direcciones);
  const primaryAddress = addresses[0];

  return {
    id: row.id,
    title: row.nombre,
    vence: publicacion?.fin ?? null,
    image_url: images[0]?.path ?? null,
    original_price: row.precio_anterior,
    promo_price: row.precio,
    is_gold: !!(publicacion?.destacar && publicacion?.publicar_instagram),
    exclusiva: !!row.exclusiva,
    dias_validos: diasValidosDesdeColumnas(row.dias_modo, row.dias_semana, row.dias_fechas),
    offer_label: offerLabel,
    description: row.descripcion?.trim() || null,
    seller: {
      id: row.comercio.id,
      business_name: row.comercio.nombre,
      city: primaryAddress?.ciudad ?? '',
      address: primaryAddress ? addressLine(primaryAddress) : undefined,
      addresses,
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

  // listar_promos_home no incluye el fin. Una sola consulta para todas las secciones.
  const ids = [...new Set(rows.map(r => r.id))];
  if (ids.length) {
    const now = new Date().toISOString();
    const { data: windows, error: windowError } = await supabase.from('promo_publicacion')
      .select('id_promo, fin').in('id_promo', ids).in('estado', ['ACTIVE', 'CONFIRMED'])
      .lte('inicio', now).gt('fin', now).order('inicio');
    if (windowError) console.warn('No se pudieron cargar los vencimientos', windowError.code);
    const ends = new Map((windows ?? []).map(w => [w.id_promo, w.fin]));
    for (const row of rows) row.vence = ends.get(row.id) ?? null;
  }

  const bySection = (section: string) =>
    rows.filter((r) => r.section === section).map(({ section: _s, ...rest }) => rest);

  return {
    exclusive: bySection('exclusive'),
    featured: bySection('featured'),
    nearby: bySection('nearby'),
    all: bySection('all'),
  };
}

/**
 * Ventana de una publicación (`promo_publicacion.inicio` / `fin`) a partir de
 * los días elegidos en el calendario.
 *
 * Los días son días argentinos, pero la base corre en UTC: guardar la ventana
 * con medianoche UTC hacía que un día terminara a las 21:00 ART (00:00 UTC del
 * día siguiente), así que las promos desaparecían de la Home y del mapa tres
 * horas antes. Argentina no tiene horario de verano: UTC-3 todo el año
 * (`supabase/migrations/20261015500000_home_dias_argentina.sql`).
 */
export function ventanaPublicacion(fechas: string[]): { inicio: string; fin: string } {
  const dias = [...new Set(fechas.filter(Boolean))].sort();
  const inicio = `${dias[0]}T00:00:00-03:00`;
  const finDate = new Date(`${dias[dias.length - 1]}T00:00:00-03:00`);
  finDate.setUTCDate(finDate.getUTCDate() + 1);
  return { inicio, fin: finDate.toISOString() };
}
