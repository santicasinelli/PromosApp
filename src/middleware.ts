import { defineMiddleware } from 'astro:middleware';
import { getSupabaseServerClient } from './lib/supabaseServer';

// Rutas que requieren estar logueado. El check de "es vendedor" (para el
// Dashboard) se hace dentro de cada página, porque necesita leer profiles.is_seller.
const PROTECTED_PREFIXES = ['/seller', '/checkout', '/cuenta', '/notificaciones'];

export const onRequest = defineMiddleware(async (context, next) => {
  const supabase = getSupabaseServerClient(context.cookies);

  const {
    data: { session },
  } = await supabase.auth.getSession();

  context.locals.supabase = supabase;
  context.locals.session = session;
  context.locals.user = session?.user ?? null;

  const needsAuth = PROTECTED_PREFIXES.some((p) => context.url.pathname.startsWith(p));
  if (needsAuth && !session) {
    const redirectTo = encodeURIComponent(context.url.pathname);
    return context.redirect(`/login?redirect=${redirectTo}`);
  }

  return next();
});
