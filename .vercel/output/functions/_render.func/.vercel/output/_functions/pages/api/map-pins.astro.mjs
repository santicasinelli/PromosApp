import { p as publicCacheHeaders } from '../../chunks/cache_Dgh2hvvp.mjs';
export { renderers } from '../../renderers.mjs';

const GET = async ({ url, locals }) => {
  const city = url.searchParams.get("ciudad");
  if (!city) {
    return new Response(JSON.stringify({ error: "Falta el parámetro ciudad" }), { status: 400 });
  }
  const { data, error } = await locals.supabase.rpc("map_promos", { target_city: city });
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
  return new Response(JSON.stringify(data ?? []), {
    status: 200,
    headers: { "Content-Type": "application/json", ...publicCacheHeaders() }
  });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
