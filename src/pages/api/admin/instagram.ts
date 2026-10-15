import type { APIRoute } from 'astro';
import { ADMIN_COOKIE, verifyAdminToken } from '../../../lib/adminAuth';
import { getSupabaseServiceClient } from '../../../lib/supabaseServer';

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Marca/desmarca una historia de Instagram como subida, para una publicación
 * y una fecha concretas. Solo accesible con la cookie de admin del panel.
 */
export const POST: APIRoute = async ({ request, cookies }) => {
  const token = cookies.get(ADMIN_COOKIE)?.value ?? null;
  const adminUser = token ? verifyAdminToken(token) : null;
  if (!adminUser) return json(401, { ok: false, error: 'No autorizado' });

  let payload: any = {};
  try {
    payload = await request.json();
  } catch {
    return json(400, { ok: false, error: 'JSON inválido' });
  }

  const pubId = typeof payload?.pubId === 'string' ? payload.pubId : '';
  const fecha = typeof payload?.fecha === 'string' ? payload.fecha : '';
  const action = payload?.action === 'undo' ? 'undo' : 'done';

  if (!UUID_RE.test(pubId) || !DATE_RE.test(fecha)) {
    return json(400, { ok: false, error: 'Datos inválidos' });
  }

  const admin = getSupabaseServiceClient();

  if (action === 'undo') {
    const { error } = await admin
      .from('instagram_historia_subida')
      .delete()
      .eq('id_promo_publicacion', pubId)
      .eq('fecha', fecha);
    if (error) return json(500, { ok: false, error: error.message });
    return json(200, { ok: true, action });
  }

  const { error } = await admin
    .from('instagram_historia_subida')
    .upsert(
      { id_promo_publicacion: pubId, fecha },
      { onConflict: 'id_promo_publicacion,fecha' },
    );
  if (error) return json(500, { ok: false, error: error.message });
  return json(200, { ok: true, action });
};
