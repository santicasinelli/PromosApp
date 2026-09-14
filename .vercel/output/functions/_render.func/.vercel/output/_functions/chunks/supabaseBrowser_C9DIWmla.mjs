import { createBrowserClient } from '@supabase/ssr';

function getSupabaseBrowserClient() {
  return createBrowserClient(
    "https://xshbssjhgfwgeqhjdwtg.supabase.co",
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhzaGJzc2poZ2Z3Z2VxaGpkd3RnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkwMDUyNDQsImV4cCI6MjEwNDU4MTI0NH0.EGt1yUcemUMFmcBzbf0M-nrjfCsOWd2v6ptLfxzthLs"
  );
}

export { getSupabaseBrowserClient as g };
