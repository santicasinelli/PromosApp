import type { APIRoute } from 'astro';
import { ADMIN_COOKIE } from '../../../lib/adminAuth';

export const GET: APIRoute = async ({ cookies, redirect }) => {
  cookies.delete(ADMIN_COOKIE, { path: '/' });
  return redirect('/admin', 303);
};

export const POST = GET;
