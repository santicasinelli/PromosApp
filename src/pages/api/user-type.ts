import type { APIRoute } from 'astro';
import { NO_CACHE_HEADERS } from '../../lib/cache';

export const GET: APIRoute = async ({ locals }) => {
  const { user, supabase } = locals;

  if (!user) {
    return new Response(JSON.stringify({ isSeller: false }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
    });
  }

  const { data } = await supabase
    .from('usuario')
    .select('tipo')
    .eq('id', user.id)
    .maybeSingle();

  const isSeller = data?.tipo === 'V' || data?.tipo === 'A';

  return new Response(JSON.stringify({ isSeller }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
  });
};
