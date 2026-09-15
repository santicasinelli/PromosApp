import { N as NO_CACHE_HEADERS } from '../../../chunks/cache_Dgh2hvvp.mjs';
import { g as getOwnSeller } from '../../../chunks/sellerAuth_CuvYuoBl.mjs';
export { renderers } from '../../../renderers.mjs';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", ...NO_CACHE_HEADERS }
});
const SELLER_PROMO_FIELDS = `
  id, nombre, descripcion, precio, estado, exclusiva, codigo,
  id_categoria, id_oferta, oferta_personalizada, created_at,
  promo_imagen ( path, orden ),
  promo_publicacion ( fechas, inicio, fin, estado )
`;
function withImageUrl(row) {
  const images = [...row.promo_imagen ?? []].sort((a, b) => a.orden - b.orden);
  const { promo_imagen, promo_publicacion, ...rest } = row;
  const activePub = (promo_publicacion ?? []).filter((pp) => pp.estado === "ACTIVE" || pp.estado === "CONFIRMED").sort((a, b) => new Date(b.created_at ?? b.inicio).getTime() - new Date(a.created_at ?? a.inicio).getTime())[0];
  return {
    ...rest,
    image_url: images[0]?.path ?? null,
    fechas: activePub?.fechas ?? null,
    pub_inicio: activePub?.inicio ?? null,
    pub_fin: activePub?.fin ?? null
  };
}
const GET = async ({ locals }) => {
  if (!locals.user) return json({ error: "No autenticado" }, 401);
  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return json({ error: "No tenés un comercio registrado" }, 404);
  const { data, error } = await locals.supabase.from("promo").select(SELLER_PROMO_FIELDS).eq("id_comercio", seller.id).order("created_at", { ascending: false });
  if (error) return json({ error: error.message }, 500);
  return json({ seller, promos: (data ?? []).map(withImageUrl) });
};
const POST = async ({ locals, request }) => {
  if (!locals.user) return json({ error: "No autenticado" }, 401);
  const seller = await getOwnSeller(locals.supabase, locals.user.id);
  if (!seller) return json({ error: "No tenés un comercio registrado" }, 404);
  const body = await request.json();
  const { data, error } = await locals.supabase.from("promo").insert({
    id_comercio: seller.id,
    nombre: body.nombre ?? body.title ?? "Nueva promoción",
    descripcion: body.descripcion ?? body.description ?? null,
    id_categoria: body.id_categoria ?? null,
    precio: body.precio ?? null,
    exclusiva: false
  }).select(SELLER_PROMO_FIELDS).single();
  if (error) return json({ error: error.message }, 500);
  return json({ promo: withImageUrl(data) }, 201);
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET,
  POST
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
