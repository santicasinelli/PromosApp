import { retorno } from '../../../lib/retorno';
import type { APIRoute } from 'astro';
import type { User } from '@supabase/supabase-js';
import { getSupabaseServerClient, getSupabaseServiceClient } from '../../../lib/supabaseServer';

// GoTrue SIEMPRE crea el auth user al hacer login con OAuth (no existe
// shouldCreateUser para OAuth). Para que "iniciar sesión con Google" no
// auto-registre un mail que no estaba dado de alta, detectamos el momento en
// que esa cuenta recién se creó (una única identidad = google nacida hace
// segundos) y la damos de baja, redirigiendo al formulario de registro ya
// precargado con el mail y los datos de Google.
function isBrandNewGoogleUser(user: User): boolean {
  const identities = user.identities ?? [];
  if (identities.length !== 1) return false;
  const identity = identities[0];
  if (identity.provider !== 'google' || !identity.created_at) return false;
  return Date.now() - Date.parse(identity.created_at) < 2 * 60 * 1000;
}

export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const code = url.searchParams.get('code');
  const flowId = url.searchParams.get('sb_flow_id') ?? undefined;
  const redirectTo = retorno(url);

  if (code) {
    const supabase = getSupabaseServerClient(cookies);
    const { data, error } = await supabase.auth.exchangeCodeForSession(
      code,
      flowId ? { flowId } : undefined,
    );
    if (error) {
      return redirect(
        `/login?auth_error=${encodeURIComponent('No pudimos completar el inicio de sesión con Google. Probá de nuevo.')}`,
      );
    }

    const user = data.session?.user;
    if (user && isBrandNewGoogleUser(user)) {
      // Cuenta recién creada por Google → no está registrada: la eliminamos y
      // mandamos al registro. La fila de `usuario` la creó el trigger
      // handle_new_user en la misma operación; la borramos antes que el auth
      // user para no chocar con la FK.
      try {
        const admin = getSupabaseServiceClient();
        await admin.from('usuario').delete().eq('id', user.id);
        await admin.auth.admin.deleteUser(user.id);
      } catch {
        // Si no se pudo borrar, al menos no mostramos un error.
      }
      await supabase.auth.signOut().catch(() => {});

      const meta = user.user_metadata ?? {};
      const fullName: string = meta.full_name ?? meta.name ?? '';
      const par = new URLSearchParams({
        email: user.email ?? '',
        nombre: String(meta.given_name ?? fullName.split(' ')[0] ?? ''),
        apellido: String(meta.family_name ?? fullName.split(' ').slice(1).join(' ') ?? ''),
        origin: 'google',
      });
      return redirect(`/register?${par}`);
    }
  }

  return redirect(redirectTo);
};
