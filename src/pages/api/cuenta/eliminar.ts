import type { APIRoute } from 'astro';
import { getSupabaseServerClient, getSupabaseServiceClient } from '../../../lib/supabaseServer';

const respond = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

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

export const POST: APIRoute = async ({ cookies }) => {
  const supabase = getSupabaseServerClient(cookies);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return respond(401, { error: 'No autorizado.' });

  const admin = getSupabaseServiceClient();

  // Juntamos las rutas de Storage por si el usuario es vendedor, para borrar
  // los archivos (logos y fotos de promos) también.
  const { data: comercios } = await admin
    .from('comercio')
    .select('id, logo_path, banner_path')
    .eq('id_vendedor', user.id);
  const comercioIds = (comercios ?? []).map((c) => c.id);

  const { data: promos } =
    comercioIds.length > 0
      ? await admin.from('promo').select('id').in('id_comercio', comercioIds)
      : { data: ([] as { id: string }[]) };
  const promoIds = (promos ?? []).map((p) => p.id);

  const { data: images } =
    promoIds.length > 0
      ? await admin.from('promo_imagen').select('path').in('id_promo', promoIds)
      : { data: ([] as { path: string }[]) };

  // Borrado transaccional de toda la data (conserva email/nombre en
  // `cuenta_eliminada` como señal de cuenta eliminada).
  const { error } = await admin.rpc('eliminar_mi_cuenta', { p_usuario: user.id });
  if (error) return respond(500, { error: error.message });

  // Archivos en Storage (mejor esfuerzo).
  if (images && images.length > 0) {
    await admin.storage
      .from('promo-images')
      .remove(images.map((i) => storagePathFromUrl(i.path, 'promo-images')));
  }
  const logoPaths = (comercios ?? []).map((c) => c.logo_path).filter(Boolean) as string[];
  if (logoPaths.length > 0) {
    await admin.storage.from('logos').remove(logoPaths.map((p) => storagePathFromUrl(p, 'logos')));
  }
  const bannerPaths = (comercios ?? [])
    .map((c) => c.banner_path)
    .filter(
      (p): p is string =>
        typeof p === 'string' &&
        p.length > 0 &&
        !/^https?:\/\//i.test(p) &&
        !p.startsWith('/'),
    );
  if (bannerPaths.length > 0) {
    await admin.storage
      .from('comercio-banners')
      .remove(bannerPaths.map((p) => storagePathFromUrl(p, 'comercio-banners')));
  }

  // Eliminamos el auth user: ya no hay forma de iniciar sesión.
  await admin.auth.admin.deleteUser(user.id).catch(() => {});

  // Limpiamos la sesión del navegador.
  await supabase.auth.signOut().catch(() => {});

  return respond(200, { ok: true });
};