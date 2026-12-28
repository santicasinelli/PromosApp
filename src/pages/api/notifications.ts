import type { APIRoute } from 'astro';
import { NO_CACHE_HEADERS } from '../../lib/cache';
import { logoUrl } from '../../lib/promos';
import { getSupabaseServiceClient } from '../../lib/supabaseServer';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
  });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getUnread(supabase: any, userId: string): Promise<{ count: number | null; error: any }> {
  const { count, error } = await supabase
    .from('notificacion')
    .select('id', { count: 'exact', head: true })
    .eq('id_usuario', userId)
    .eq('leida', false);
  return { count, error };
}

export const GET: APIRoute = async ({ url, locals }) => {
  const { user, supabase } = locals;
  const summary =
    url.searchParams.get('summary') === '1' || url.searchParams.get('resumen') === '1';

  if (!user) {
    return json(
      summary
        ? { authenticated: false, unread: 0 }
        : { authenticated: false, unread: 0, notifications: [] },
    );
  }

  const { count, error: countError } = await getUnread(supabase, user.id);
  if (countError) return json({ error: countError.message }, 500);
  const unread = count ?? 0;

  if (summary) return json({ authenticated: true, unread });

  // RLS limita la lectura a las notificaciones del usuario autenticado.
  const { data: rows, error } = await supabase
    .from('notificacion')
    .select('id, tipo, leida, created_at, id_comercio, id_promo')
    .eq('id_usuario', user.id)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) return json({ error: error.message }, 500);

  const list = rows ?? [];
  if (list.length === 0) return json({ authenticated: true, unread, notifications: [] });

  // Los datos de la promo y del comercio se completan del lado del servidor:
  // una promo que ya terminó sigue existiendo para mostrar el aviso, aunque su
  // RLS pública ya no la muestre.
  const service = getSupabaseServiceClient();
  const promoIds = [...new Set<string>(list.map((r: any) => r.id_promo).filter(Boolean))];
  const comercioIds = [...new Set<string>(list.map((r: any) => r.id_comercio).filter(Boolean))];

  const [promosRes, comerciosRes] = await Promise.all([
    promoIds.length
      ? service
          .from('promo')
          .select(`
            id, nombre, descripcion, precio, precio_anterior, exclusiva, estado,
            oferta:oferta ( nombre ),
            oferta_personalizada,
            promo_imagen ( path, orden )
          `)
          .in('id', promoIds)
      : Promise.resolve({ data: [], error: null }),
    service.from('comercio').select('id, nombre, logo_path').in('id', comercioIds),
  ]);

  const promoById = new Map<string, any>(
    (promosRes.data ?? []).map((p: any) => [p.id, p]),
  );
  const comercioById = new Map<string, any>(
    (comerciosRes.data ?? []).map((c: any) => [c.id, c]),
  );

  const notifications = list.map((n: any) => {
    const c = comercioById.get(n.id_comercio);
    const p = n.id_promo ? promoById.get(n.id_promo) : null;
    const images = p ? [...(p.promo_imagen ?? [])].sort((a: any, b: any) => a.orden - b.orden) : [];
    const offer = p
      ? p.oferta_personalizada?.trim() || p.oferta?.nombre?.trim() || null
      : null;

    return {
      id: n.id,
      tipo: n.tipo,
      leida: !!n.leida,
      created_at: n.created_at,
      comercio: {
        id: n.id_comercio,
        nombre: c?.nombre ?? 'Comercio',
        logo_url: logoUrl(supabase, c?.logo_path),
      },
      promo: p
        ? {
            id: p.id,
            title: p.nombre,
            description: p.descripcion?.trim() || null,
            image_url: images[0]?.path ?? null,
            offer_label: offer,
            promo_price: p.precio,
            original_price: p.precio_anterior,
            exclusiva: !!p.exclusiva,
            active: p.estado === 'PUBLISHED' || p.estado === 'ACTIVE',
          }
        : null,
    };
  });

  return json({ authenticated: true, unread, notifications });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const { user, supabase } = locals;
  if (!user) return json({ error: 'No autenticado' }, 401);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Pedido inválido' }, 400);
  }

  if (body?.action === 'mark_all_read') {
    const { error } = await supabase
      .from('notificacion')
      .update({ leida: true })
      .eq('id_usuario', user.id)
      .eq('leida', false);
    if (error) return json({ error: error.message }, 500);
  } else if (body?.action === 'mark_read') {
    const id = typeof body?.id === 'string' ? body.id : '';
    if (!UUID_RE.test(id)) return json({ error: 'Notificación inválida' }, 400);
    const { error } = await supabase
      .from('notificacion')
      .update({ leida: true })
      .eq('id_usuario', user.id)
      .eq('id', id);
    if (error) return json({ error: error.message }, 500);
  } else {
    return json({ error: 'Acción inválida' }, 400);
  }

  const { count, error: countError } = await getUnread(supabase, user.id);
  if (countError) return json({ error: countError.message }, 500);
  return json({ ok: true, unread: count ?? 0 });
};
