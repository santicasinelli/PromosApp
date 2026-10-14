import type { APIRoute } from 'astro';
import { ADMIN_COOKIE, isValidAdminCredentials, signAdminToken } from '../../../lib/adminAuth';

const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 días, igual que el token

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const username = String(form.get('username') ?? '').trim();
  const password = String(form.get('password') ?? '');

  if (!isValidAdminCredentials(username, password)) {
    return redirect('/admin?error=1', 303);
  }

  cookies.set(ADMIN_COOKIE, signAdminToken(username), {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: import.meta.env.PROD,
    maxAge: COOKIE_MAX_AGE,
  });

  return redirect('/admin', 303);
};
