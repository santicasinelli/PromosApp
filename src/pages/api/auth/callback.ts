import type { APIRoute } from 'astro';
import { getSupabaseServerClient } from '../../../lib/supabaseServer';

export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const code = url.searchParams.get('code');
  const redirectTo = url.searchParams.get('redirect') || '/';

  if (code) {
    const supabase = getSupabaseServerClient(cookies);
    await supabase.auth.exchangeCodeForSession(code);
  }

  return redirect(redirectTo);
};
