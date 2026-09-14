import type { APIRoute } from 'astro';
import { getCategories } from '../../lib/promos';
import { publicCacheHeaders } from '../../lib/cache';

export const GET: APIRoute = async ({ locals }) => {
  const categories = await getCategories(locals.supabase);
  return new Response(JSON.stringify(categories), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      ...publicCacheHeaders(3600, 86400), // cambia casi nunca: 1h de cache, 1 día de SWR
    },
  });
};
