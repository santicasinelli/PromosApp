import { createServerClient, type CookieOptionsWithName } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import type { AstroCookies } from 'astro';

const COOKIE_OPTIONS: CookieOptionsWithName = {
  path: '/',
  sameSite: 'lax',
  httpOnly: true,
  secure: import.meta.env.PROD,
};

/**
 * Crea un cliente de Supabase atado a las cookies del request/response de Astro.
 * Usar en páginas .astro (Astro.cookies) y en API routes (context.cookies).
 */
export function getSupabaseServerClient(cookies: AstroCookies) {
  return createServerClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        get(key:string) {
          return cookies.get(key)?.value;
        },
        set(key:string, value:string, options:CookieOptionsWithName) {
          cookies.set(key, value, { ...COOKIE_OPTIONS, ...options });
        },
        remove(key:string, options:CookieOptionsWithName) {
          cookies.delete(key, { ...COOKIE_OPTIONS, ...options });
        },
      },
    },
  );
}

/**
 * Cliente con Service Role: SOLO para API routes de servidor que necesiten
 * saltar RLS (ej: procesar webhook de Mercado Pago). Nunca importar desde
 * código que corra en el cliente.
 */
export function getSupabaseServiceClient() {
  return createClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } },
  );
}
