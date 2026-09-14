import type { APIRoute } from 'astro';
import { publicCacheHeaders } from '../../lib/cache';

export const GET: APIRoute = async ({ locals }) => {
  const { data, error } = await locals.supabase.from('oferta').select('id, nombre').order('nombre');
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  return new Response(JSON.stringify(data ?? []), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...publicCacheHeaders(3600, 86400) },
  });
};
