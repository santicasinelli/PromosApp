import { defineMiddleware } from 'astro:middleware';
import { createClient } from '@supabase/supabase-js';
import { getSupabaseServerClient } from './lib/supabaseServer';
const privados = ['/seller', '/checkout', '/cuenta', '/ahorro', '/metricas', '/caja', '/gestion'];
export const onRequest = defineMiddleware(async (context, next) => {
  const { request, url, locals, cookies } = context;
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  const mobile = token && url.pathname.startsWith('/api/');
  if (
    url.pathname.startsWith('/api/') &&
    !['GET', 'HEAD', 'OPTIONS'].includes(request.method) &&
    request.headers.has('origin') &&
    request.headers.get('origin') !== url.origin &&
    !mobile
  )
    return new Response(null, { status: 403 });
  const supabase = mobile
    ? createClient(import.meta.env.PUBLIC_SUPABASE_URL, import.meta.env.PUBLIC_SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: 'Bearer ' + token } },
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : getSupabaseServerClient(cookies);
  const session = mobile ? null : (await supabase.auth.getSession()).data.session;
  const user = mobile || session ? (await supabase.auth.getUser(mobile ? token : undefined)).data.user : null;
  locals.supabase = supabase;
  locals.session = user && session ? { ...session, user } : null;
  locals.user = user;
  if (!user && privados.some((p) => url.pathname.startsWith(p)))
    return context.redirect('/login?redirect=' + encodeURIComponent(url.pathname));
  const response = await next();
  if (user || response.headers.has('set-cookie') || url.pathname.startsWith('/admin'))
    response.headers.set('Cache-Control', 'private, no-store');
  return response;
});
