import type { APIRoute } from 'astro';
import { NO_CACHE_HEADERS } from '../../../../lib/cache';
import { soloFiltrosManuales, normalizarCanal } from '../../../../lib/promos';
import { catalogType } from '../../../../lib/productCatalog';
import { getSupabaseServiceClient } from '../../../../lib/supabaseServer';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
  });

// `comercio(online)` lo necesita el editor: si el comercio es online, la promo
// solo puede ser 'online' y el formulario tiene que ofrecer una sola opción.
// `promo_filtro(filtros(slug))` trae los filtros que el vendedor eligió a mano
// (enefectivo / contarjeta); los derivados no hacen falta para pintar checks.
//
// Ojo con los espacios: el parser de select de PostgREST los rechaza en el
// doble anidado (`promo_filtro ( filtros ( slug ) )` -> PGRST100). El embed de
// un solo nivel los tolera, pero más vale no mezclar estilos.
const SELLER_PROMO_FIELDS = `
  id, nombre, descripcion, precio, precio_anterior, estado,
  id_categoria, categoria_slug, subcategoria_slug,
  id_oferta, oferta_personalizada, exclusiva, canal,
  dias_modo, dias_semana, dias_fechas,
  comercio(online),
  promo_imagen ( path, orden ),
  promo_filtro(filtros(slug))
`;

// Campos editables desde el creador de promo. `estado` se maneja aparte
// (pasar a 'ACTIVE' ocurre vía el flujo de checkout/pago, no desde acá).
const EDITABLE_FIELDS = [
  'nombre',
  'descripcion',
  'precio',
  'precio_anterior',
  'id_oferta',
  'oferta_personalizada',
  'exclusiva',
  'canal',
  'dias_modo',
  'dias_semana',
  'dias_fechas',
] as const;

/**
 * Los tres campos de días válidos viajan juntos desde el editor y se guardan
 * como un solo estado coherente: el modo elegido + su lista, o todos null
 * para "todos los días". Normalizar acá evita que un request parcial (un modo
 * sin días, o días con modo null) reviente con el check de la base.
 */
function normalizarDiasValidos(body: any): {
  dias_modo: string | null;
  dias_semana: number[] | null;
  dias_fechas: string[] | null;
} {
  const modo = body.dias_modo === 'semana' || body.dias_modo === 'fechas' ? body.dias_modo : null;

  if (modo === 'semana') {
    const bruto: unknown[] = Array.isArray(body.dias_semana) ? body.dias_semana : [];
    const dias = [...new Set<number>(bruto.map((n) => Number(n)))]
      .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7)
      .sort((a, b) => a - b);
    return dias.length
      ? { dias_modo: 'semana', dias_semana: dias, dias_fechas: null }
      : { dias_modo: null, dias_semana: null, dias_fechas: null };
  }

  if (modo === 'fechas') {
    const bruto: unknown[] = Array.isArray(body.dias_fechas) ? body.dias_fechas : [];
    const fechas = [...new Set<string>(bruto.map((f) => String(f)))]
      .filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f))
      .sort();
    return fechas.length
      ? { dias_modo: 'fechas', dias_semana: null, dias_fechas: fechas }
      : { dias_modo: null, dias_semana: null, dias_fechas: null };
  }

  return { dias_modo: null, dias_semana: null, dias_fechas: null };
}

function withImageUrl(row: any) {
  const images = [...(row.promo_imagen ?? [])].sort((a: any, b: any) => a.orden - b.orden);
  const { promo_imagen, promo_filtro, comercio, ...rest } = row;
  return {
    ...rest,
    image_url: images[0]?.path ?? null,
    comercio_online: !!comercio?.online,
    filtros_manuales: (promo_filtro ?? [])
      .map((pf: any) => pf.filtros?.slug)
      .filter((s: string | null): s is string => !!s),
  };
}

/** Sincroniza las filas de `promo_filtro` de los filtros que escribe el
 * vendedor. Solo toca enefectivo y contarjeta: el resto los mantienen
 * triggers y hay que dejarlos intactos. */
async function syncFiltrosManuales(
  supabase: any,
  promoId: string,
  slugs: unknown
) {
  const deseados = soloFiltrosManuales(slugs);

  const { data: filtros } = await supabase.from('filtros').select('id, slug');
  const porSlug = new Map((filtros ?? []).map((f: any) => [f.slug, f.id]));

  const objetivo = new Set(deseados.map((s) => porSlug.get(s)).filter(Boolean));
  const actuales = (await supabase
    .from('promo_filtro')
    .select('id_filtro')
    .eq('id_promo', promoId))
    .data?.map((r: any) => r.id_filtro) ?? [];

  const aBorrar = actuales.filter((id) =>
    (filtros ?? []).some(
      (f: any) => f.id === id && ['enefectivo', 'contarjeta'].includes(f.slug) && !objetivo.has(id)
    )
  );
  if (aBorrar.length) {
    await supabase.from('promo_filtro').delete().eq('id_promo', promoId).in('id_filtro', aBorrar);
  }

  const aCrear = [...objetivo].filter((id) => !actuales.includes(id as string));
  if (aCrear.length) {
    await supabase
      .from('promo_filtro')
      .insert(aCrear.map((id) => ({ id_promo: promoId, id_filtro: id })));
  }
}


export const GET: APIRoute = async ({ params, locals }) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);
  if (!params.id) return json({ error: 'Falta id' }, 400);

  const { data, error } = await locals.supabase
    .from('promo')
    .select(SELLER_PROMO_FIELDS)
    .eq('id', params.id)
    .maybeSingle();

  if (error) return json({ error: error.message }, 500);
  if (!data) return json({ error: 'No encontrada' }, 404);
  return json({ promo: withImageUrl(data) });
};

export const PATCH: APIRoute = async ({ params, request, locals }) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);
  if (!params.id) return json({ error: 'Falta id' }, 400);

  const body = await request.json();
  const updates: Record<string, unknown> = {};
  for (const field of EDITABLE_FIELDS) {
    if (field in body) updates[field] = body[field];
  }
  // Categoría y subcategoría viajan siempre juntas y deben ser un par válido
  // del catálogo (la base también lo exige con FK compuesta + trigger).
  if ('categoria_slug' in body || 'subcategoria_slug' in body) {
    const pair = catalogType(body.categoria_slug, body.subcategoria_slug);
    if (!pair) return json({ error: 'Elegí una categoría y una subcategoría válidas.' }, 400);
    updates.categoria_slug = pair.group.slug;
    updates.subcategoria_slug = pair.item.slug;
  }
  // `canal` es un enum: si el cliente manda cualquier otra cosa, se cae a
  // 'enlocal' en vez de reventar la request con un 500 de Postgres.
  if ('canal' in updates) updates.canal = normalizarCanal(updates.canal);
  if ('exclusiva' in updates) updates.exclusiva = !!updates.exclusiva;
  // Los días válidos se normalizan siempre juntos: un modo vacío vuelve a
  // "todos los días" en vez de guardar una fila que viola el check.
  if ('dias_modo' in body || 'dias_semana' in body || 'dias_fechas' in body) {
    Object.assign(updates, normalizarDiasValidos(body));
  }
  updates.updated_at = new Date().toISOString();

  // RLS (policy de "solo el dueño edita") ya garantiza que solo el vendedor
  // dueño del comercio puede tocar esta fila; no hace falta re-validar acá.
  const { data, error } = await locals.supabase
    .from('promo')
    .update(updates)
    .eq('id', params.id)
    .select(SELLER_PROMO_FIELDS)
    .maybeSingle();

  if (error) return json({ error: error.message }, 500);
  if (!data) return json({ error: 'No encontrada' }, 404);

  // Los filtros que elige el vendedor viven en `promo_filtro`, no en columnas
  // de `promo`, así que van aparte del update anterior.
  if ('filtros_manuales' in body) {
    await syncFiltrosManuales(locals.supabase, params.id, body.filtros_manuales);
  }

  // La imagen vive en `promo_imagen`, no en una columna de `promo`. Se
  // maneja una sola imagen principal (orden = 0); ver índice único
  // `promo_imagen_id_promo_orden_key` creado en la migración de alineación.
  if ('image_url' in body) {
    if (body.image_url) {
      await locals.supabase
        .from('promo_imagen')
        .upsert(
          { id_promo: params.id, path: body.image_url, orden: 0 },
          { onConflict: 'id_promo,orden' },
        );
    } else {
      await locals.supabase.from('promo_imagen').delete().eq('id_promo', params.id).eq('orden', 0);
    }
  }

  const { data: refreshed } = await locals.supabase
    .from('promo')
    .select(SELLER_PROMO_FIELDS)
    .eq('id', params.id)
    .maybeSingle();

  return json({ promo: withImageUrl(refreshed ?? data) });
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);
  if (!params.id) return json({ error: 'Falta id' }, 400);

  // `promo_imagen.path` guarda el URL completo del objeto (no el path de
  // storage), así que extraemos el path real para poder borrarlo.
  const storagePathFromUrl = (value: string, bucket: string): string => {
    try {
      const url = new URL(value);
      const marker = `/object/public/${bucket}/`;
      const idx = url.pathname.indexOf(marker);
      if (idx >= 0) return url.pathname.slice(idx + marker.length);
    } catch {
      // no es un URL; se asume que ya es un path
    }
    return value;
  };

  // Las imágenes se traen con el cliente del vendedor (RLS: solo las suyas).
  const { data: images } = await locals.supabase
    .from('promo_imagen')
    .select('path')
    .eq('id_promo', params.id);

  // `select('id')` devuelve la fila que RLS deja borrar: si el vendedor no es
  // dueño, el DELETE afecta 0 filas y eso hay que reportarlo, no silenciarlo.
  const { data: deleted, error } = await locals.supabase
    .from('promo')
    .delete()
    .eq('id', params.id)
    .select('id')
    .maybeSingle();

  if (error) return json({ error: error.message }, 500);
  if (!deleted) return json({ error: 'Promo no encontrada o no autorizada' }, 404);

  if (images && images.length > 0) {
    const admin = getSupabaseServiceClient();
    const paths = images.map((i) => storagePathFromUrl(i.path, 'promo-images'));
    try {
      await admin.storage.from('promo-images').remove(paths);
    } catch {
      // Mejor esfuerzo: un archivo huerfano no rompe el borrado.
    }
  }
  return json({ ok: true });
};
