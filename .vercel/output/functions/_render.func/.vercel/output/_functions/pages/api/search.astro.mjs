import { p as publicCacheHeaders } from '../../chunks/cache_Dgh2hvvp.mjs';
export { renderers } from '../../renderers.mjs';

const GET = async ({ url, locals }) => {
  const city = url.searchParams.get("ciudad");
  const q = url.searchParams.get("q")?.trim() || null;
  const categoriaId = url.searchParams.get("categoria")?.trim() || null;
  if (!city) {
    return new Response(JSON.stringify({ error: "Falta el parámetro ciudad" }), { status: 400 });
  }
  const { data, error } = await locals.supabase.rpc("buscar_promos", {
    p_ciudad: city,
    p_q: q,
    p_categoria_id: categoriaId,
    p_limite: 40
  });
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
  return new Response(JSON.stringify(data ?? []), {
    status: 200,
    headers: { "Content-Type": "application/json", ...publicCacheHeaders(30, 120) }
  });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
