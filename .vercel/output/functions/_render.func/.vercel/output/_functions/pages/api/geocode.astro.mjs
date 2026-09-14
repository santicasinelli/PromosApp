import { N as NO_CACHE_HEADERS } from '../../chunks/cache_Dgh2hvvp.mjs';
export { renderers } from '../../renderers.mjs';

async function resolveCityFromCoords(lat, lon) {
  const base = "https://nominatim.openstreetmap.org/reverse";
  const url = `${base}?lat=${lat}&lon=${lon}&format=jsonv2`;
  const res = await fetch(url, {
    headers: { "User-Agent": "PromosApp/1.0 (contacto: promosappcontact@gmail.com)" }
  });
  if (!res.ok) return null;
  const data = await res.json();
  const address = data?.address ?? {};
  return address.city || address.town || address.village || address.municipality || null;
}

const GET = async ({ url }) => {
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  if (Number.isNaN(lat) || Number.isNaN(lon)) {
    return new Response(JSON.stringify({ error: "lat/lon inválidos" }), {
      status: 400,
      headers: { "Content-Type": "application/json", ...NO_CACHE_HEADERS }
    });
  }
  const city = await resolveCityFromCoords(lat, lon);
  return new Response(JSON.stringify({ city }), {
    status: 200,
    // Resultado por-coordenada, no personal, pero corto: 1h alcanza y baja carga
    // sobre el proveedor de geocoding sin afectar el requisito de Supabase.
    headers: { "Content-Type": "application/json", "Cache-Control": "public, s-maxage=3600" }
  });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
