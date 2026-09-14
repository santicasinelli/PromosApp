import { N as NO_CACHE_HEADERS } from '../../chunks/cache_Dgh2hvvp.mjs';
export { renderers } from '../../renderers.mjs';

const GET = async ({ url }) => {
  const address = url.searchParams.get("address");
  const city = url.searchParams.get("city") ?? "";
  if (!address) {
    return new Response(JSON.stringify({ error: "Falta el parámetro address" }), {
      status: 400,
      headers: { "Content-Type": "application/json", ...NO_CACHE_HEADERS }
    });
  }
  const query = encodeURIComponent(`${address}, ${city}, Argentina`);
  const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${query}&format=jsonv2&limit=1`, {
    headers: { "User-Agent": "PromosApp/1.0 (contacto: promosappcontact@gmail.com)" }
  });
  if (!res.ok) {
    return new Response(JSON.stringify({ error: "No se pudo geocodificar la dirección" }), {
      status: 502,
      headers: { "Content-Type": "application/json", ...NO_CACHE_HEADERS }
    });
  }
  const results = await res.json();
  const first = results?.[0];
  if (!first) {
    return new Response(JSON.stringify({ lat: null, lon: null }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...NO_CACHE_HEADERS }
    });
  }
  return new Response(JSON.stringify({ lat: Number(first.lat), lon: Number(first.lon) }), {
    status: 200,
    headers: { "Content-Type": "application/json", ...NO_CACHE_HEADERS }
  });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
