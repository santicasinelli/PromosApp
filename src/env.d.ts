/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

type SupabaseClientType = import('@supabase/supabase-js').SupabaseClient;
type SessionType = import('@supabase/supabase-js').Session;
type UserType = import('@supabase/supabase-js').User;

declare module 'astro' {
  interface App {
    locals: {
      supabase: SupabaseClientType;
      session: SessionType | null;
      user: UserType | null;
    };
  }
}

interface ImportMetaEnv {
  readonly PUBLIC_SUPABASE_URL: string;
  readonly PUBLIC_SUPABASE_ANON_KEY: string;
  readonly SUPABASE_SERVICE_ROLE_KEY: string;
  readonly MP_ACCESS_TOKEN: string;
  readonly PUBLIC_MP_PUBLIC_KEY: string;
  // Credenciales de prueba de Mercado Pago (sandbox). Si estan seteadas, el
  // backend las usa en lugar de las reales: ver src/lib/mercadopago.ts.
  readonly TEST_MP_ACCESS_TOKEN?: string;
  readonly PUBLIC_TEST_MP_PUBLIC_KEY?: string;
  readonly PUBLIC_SITE_URL: string;
  readonly ADMIN_USERNAME: string;
  readonly ADMIN_PASSWORD: string;
  readonly ADMIN_SECRET: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
