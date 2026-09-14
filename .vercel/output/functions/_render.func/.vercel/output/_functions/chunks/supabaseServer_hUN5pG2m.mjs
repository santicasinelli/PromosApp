import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

const COOKIE_OPTIONS = {
  path: "/",
  sameSite: "lax",
  httpOnly: true,
  secure: true
};
function getSupabaseServerClient(cookies) {
  return createServerClient(
    "https://xshbssjhgfwgeqhjdwtg.supabase.co",
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhzaGJzc2poZ2Z3Z2VxaGpkd3RnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkwMDUyNDQsImV4cCI6MjEwNDU4MTI0NH0.EGt1yUcemUMFmcBzbf0M-nrjfCsOWd2v6ptLfxzthLs",
    {
      cookies: {
        get(key) {
          return cookies.get(key)?.value;
        },
        set(key, value, options) {
          cookies.set(key, value, { ...COOKIE_OPTIONS, ...options });
        },
        remove(key, options) {
          cookies.delete(key, { ...COOKIE_OPTIONS, ...options });
        }
      }
    }
  );
}
function getSupabaseServiceClient() {
  return createClient(
    "https://xshbssjhgfwgeqhjdwtg.supabase.co",
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhzaGJzc2poZ2Z3Z2VxaGpkd3RnIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4OTAwNTI0NCwiZXhwIjoyMTA0NTgxMjQ0fQ.2Tgw7kBMV7HZZaAFYZHWZMr_xiGSqnSimRs82s6VN3U",
    { auth: { persistSession: false } }
  );
}

export { getSupabaseServiceClient as a, getSupabaseServerClient as g };
