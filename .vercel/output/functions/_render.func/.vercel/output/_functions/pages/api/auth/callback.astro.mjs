import { g as getSupabaseServerClient } from '../../../chunks/supabaseServer_hUN5pG2m.mjs';
export { renderers } from '../../../renderers.mjs';

const GET = async ({ url, cookies, redirect }) => {
  const code = url.searchParams.get("code");
  const redirectTo = url.searchParams.get("redirect") || "/";
  if (code) {
    const supabase = getSupabaseServerClient(cookies);
    await supabase.auth.exchangeCodeForSession(code);
  }
  return redirect(redirectTo);
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
