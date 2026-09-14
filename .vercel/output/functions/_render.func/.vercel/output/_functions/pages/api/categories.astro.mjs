import { g as getCategories } from '../../chunks/promos_BzZZS8yc.mjs';
import { p as publicCacheHeaders } from '../../chunks/cache_Dgh2hvvp.mjs';
export { renderers } from '../../renderers.mjs';

const GET = async ({ locals }) => {
  const categories = await getCategories(locals.supabase);
  return new Response(JSON.stringify(categories), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      ...publicCacheHeaders(3600, 86400)
      // cambia casi nunca: 1h de cache, 1 día de SWR
    }
  });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
