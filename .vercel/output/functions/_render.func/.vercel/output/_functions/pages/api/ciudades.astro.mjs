import { p as publicCacheHeaders } from '../../chunks/cache_Dgh2hvvp.mjs';
export { renderers } from '../../renderers.mjs';

const GET = async ({ url, locals }) => {
  const q = url.searchParams.get("q")?.trim() || null;
  const { data, error } = await locals.supabase.rpc("listar_ciudades", {
    p_q: q,
    p_limite: 20
  });
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
  return new Response(JSON.stringify(data ?? []), {
    status: 200,
    headers: { "Content-Type": "application/json", ...publicCacheHeaders(300, 3600) }
  });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
