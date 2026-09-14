import { a as getHomeSections } from '../../chunks/promos_BzZZS8yc.mjs';
import { p as publicCacheHeaders } from '../../chunks/cache_Dgh2hvvp.mjs';
export { renderers } from '../../renderers.mjs';

const GET = async ({ url, locals }) => {
  const city = url.searchParams.get("ciudad");
  if (!city) {
    return new Response(JSON.stringify({ error: "Falta el parámetro ciudad" }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }
  const lat = url.searchParams.get("lat");
  const lon = url.searchParams.get("lon");
  const sections = await getHomeSections(locals.supabase, {
    city,
    lat: lat ? Number(lat) : void 0,
    lon: lon ? Number(lon) : void 0
  });
  return new Response(JSON.stringify(sections), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      ...publicCacheHeaders()
      // s-maxage=60, stale-while-revalidate=300
    }
  });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
