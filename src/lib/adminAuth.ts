import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Autenticación del panel de administración (`/admin`). Es un login propio,
 * separado del login de vendedores/clientes (Supabase Auth): un solo usuario
 * fijado por variables de entorno, con sesión firmada en una cookie httpOnly.
 *
 * Variables de entorno (ver `.env`):
 * - ADMIN_USERNAME
 * - ADMIN_PASSWORD
 * - ADMIN_SECRET   (clave para firmar la cookie; tiene que ser larga y aleatoria)
 */

export const ADMIN_COOKIE = 'promosapp_admin';

const TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 días

function secret(): string {
  return import.meta.env.ADMIN_SECRET ?? '';
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export function adminCredentials(): { username: string; password: string } {
  return {
    username: import.meta.env.ADMIN_USERNAME ?? '',
    password: import.meta.env.ADMIN_PASSWORD ?? '',
  };
}

/** Valida usuario y contraseña contra las variables de entorno. */
export function isValidAdminCredentials(username: string, password: string): boolean {
  const creds = adminCredentials();
  if (!creds.username || !creds.password) return false;
  return safeEqual(username, creds.username) && safeEqual(password, creds.password);
}

/** Firma un token de sesión de admin con vencimiento. */
export function signAdminToken(username: string): string {
  const payload = b64url(JSON.stringify({ u: username, exp: Date.now() + TTL_MS }));
  const sig = createHmac('sha256', secret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

/** Verifica el token y devuelve el username si es válido, o `null`. */
export function verifyAdminToken(token: string): string | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig || !secret()) return null;

  const expected = createHmac('sha256', secret()).update(payload).digest();
  const got = Buffer.from(sig, 'base64url');
  if (got.length !== expected.length || !timingSafeEqual(expected, got)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof data.exp !== 'number' || data.exp < Date.now()) return null;
    return typeof data.u === 'string' ? data.u : null;
  } catch {
    return null;
  }
}
