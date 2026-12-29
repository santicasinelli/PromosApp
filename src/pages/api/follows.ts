import type { APIRoute } from 'astro';
import { NO_CACHE_HEADERS } from '../../lib/cache';
import { logoUrl } from '../../lib/promos';
import { COMERCIO_DIRECCIONES_SELECT, mapComercioDirecciones } from '../../lib/commerceAddresses';
import { getSupabaseServiceClient } from '../../lib/supabaseServer';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
  });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function countFollowers(comercioId: string): Promise<number | null> {
  const service = getSupabaseServiceClient();
  const { count, error } = await service
    .from('comercio_seguidor')
    .select('id_usuario', { count: 'exact', head: true })
    .eq('id_comercio', comercioId);
  return error ? null : count ?? 0;
}

export const GET: APIRoute = async ({ url, locals }) => {
  const { user, supabase } = locals;
  const comercioId = url.searchParams.get('comercio_id');

  // Estado puntual de un comercio: si el usuario lo sigue y cuántos seguidores tiene.
  if (comercioId) {
    if (!UUID_RE.test(comercioId)) return json({ error: 'Comercio inválido' }, 400);

    const [followers, follow] = await Promise.all([
      countFollowers(comercioId),
      user
        ? supabase
            .from('comercio_seguidor')
            .select('id_comercio')
            .eq('id_usuario', user.id)
            .eq('id_comercio', comercioId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    return json({
      authenticated: !!user,
      following: !!follow.data,
      followers: followers ?? 0,
    });
  }

  if (!user) return json({ authenticated: false, following: [] });

  // Lista de comercios que sigue el usuario (para la sección de notificaciones).
  // RLS limita la lectura a sus propias filas.
  const { data, error } = await supabase
    .from('comercio_seguidor')
    .select(`
      id_comercio, created_at,
      comercio:comercio ( id, nombre, descripcion, logo_path, direcciones:comercio_direccion ( ${COMERCIO_DIRECCIONES_SELECT} ) )
    `)
    .eq('id_usuario', user.id)
    .order('created_at', { ascending: false });

  if (error) return json({ error: error.message }, 500);

  const following = (data ?? []).flatMap((row: any) => {
    const c = row.comercio;
    if (!c) return [];
    const addresses = mapComercioDirecciones(c.direcciones);
    const ciudades = [...new Set(addresses.map((a) => a.ciudad).filter(Boolean))];
    return [
      {
        id: row.id_comercio,
        nombre: c.nombre,
        descripcion: c.descripcion ?? null,
        logo_url: logoUrl(supabase, c.logo_path),
        ciudad: ciudades.length > 0 ? ciudades.join(', ') : null,
        followed_at: row.created_at,
      },
    ];
  });

  return json({ authenticated: true, following });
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

  const comercioId = typeof body?.comercio_id === 'string' ? body.comercio_id : '';
  if (!UUID_RE.test(comercioId)) return json({ error: 'Comercio inválido' }, 400);

  const action = body?.action === 'unfollow' ? 'unfollow' : 'follow';

  // La lectura de comercio es pública: confirma que el id existe antes de
  // intentar seguir/dejar de seguir (y evita errores de FK poco claros).
  const { data: comercio, error: comercioError } = await supabase
    .from('comercio')
    .select('id')
    .eq('id', comercioId)
    .maybeSingle();
  if (comercioError) return json({ error: comercioError.message }, 500);
  if (!comercio) return json({ error: 'Comercio no encontrado' }, 404);

  if (action === 'unfollow') {
    const { error } = await supabase
      .from('comercio_seguidor')
      .delete()
      .eq('id_usuario', user.id)
      .eq('id_comercio', comercioId);
    if (error) return json({ error: error.message }, 500);
  } else {
    const { error } = await supabase
      .from('comercio_seguidor')
      .upsert(
        { id_usuario: user.id, id_comercio: comercioId },
        { onConflict: 'id_usuario,id_comercio', ignoreDuplicates: true },
      );
    if (error) return json({ error: error.message }, 500);
  }

  const followers = await countFollowers(comercioId);
  return json({ ok: true, following: action === 'follow', followers });
};
