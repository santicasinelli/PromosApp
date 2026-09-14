import { d as defineMiddleware, s as sequence } from './chunks/render-context_DSzBwlkX.mjs';
import { g as getSupabaseServerClient } from './chunks/supabaseServer_hUN5pG2m.mjs';
import 'es-module-lexer';
import './chunks/astro-designed-error-pages_CdfTnfSd.mjs';
import 'cookie';

const PROTECTED_PREFIXES = ["/seller", "/checkout", "/cuenta"];
const onRequest$1 = defineMiddleware(async (context, next) => {
  const supabase = getSupabaseServerClient(context.cookies);
  const {
    data: { session }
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

const onRequest = sequence(
	
	onRequest$1
	
);

export { onRequest };
