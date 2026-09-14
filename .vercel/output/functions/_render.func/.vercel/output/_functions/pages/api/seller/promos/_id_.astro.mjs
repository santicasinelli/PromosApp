import { N as NO_CACHE_HEADERS } from '../../../../chunks/cache_Dgh2hvvp.mjs';
export { renderers } from '../../../../renderers.mjs';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", ...NO_CACHE_HEADERS }
});
const SELLER_PROMO_FIELDS = `
  id, nombre, descripcion, precio, estado, exclusiva, codigo,
  id_categoria, id_oferta, oferta_personalizada,
  promo_imagen ( path, orden )
`;
const EDITABLE_FIELDS = [
  "nombre",
  "descripcion",
  "id_categoria",
  "precio",
  "id_oferta",
  "oferta_personalizada",
  "exclusiva",
  "codigo"
];
function withImageUrl(row) {
  const images = [...row.promo_imagen ?? []].sort((a, b) => a.orden - b.orden);
  const { promo_imagen, ...rest } = row;
  return { ...rest, image_url: images[0]?.path ?? null };
}
const GET = async ({ params, locals }) => {
  if (!locals.user) return json({ error: "No autenticado" }, 401);
  const { data, error } = await locals.supabase.from("promo").select(SELLER_PROMO_FIELDS).eq("id", params.id).maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!data) return json({ error: "No encontrada" }, 404);
  return json({ promo: withImageUrl(data) });
};
const PATCH = async ({ params, request, locals }) => {
  if (!locals.user) return json({ error: "No autenticado" }, 401);
  const body = await request.json();
  const updates = {};
  for (const field of EDITABLE_FIELDS) {
    if (field in body) updates[field] = body[field];
  }
  updates.updated_at = (/* @__PURE__ */ new Date()).toISOString();
  const { data, error } = await locals.supabase.from("promo").update(updates).eq("id", params.id).select(SELLER_PROMO_FIELDS).maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!data) return json({ error: "No encontrada" }, 404);
  if ("image_url" in body) {
    if (body.image_url) {
      await locals.supabase.from("promo_imagen").upsert(
        { id_promo: params.id, path: body.image_url, orden: 0 },
        { onConflict: "id_promo,orden" }
      );
    } else {
      await locals.supabase.from("promo_imagen").delete().eq("id_promo", params.id).eq("orden", 0);
    }
  }
  const { data: refreshed } = await locals.supabase.from("promo").select(SELLER_PROMO_FIELDS).eq("id", params.id).maybeSingle();
  return json({ promo: withImageUrl(refreshed ?? data) });
};
const DELETE = async ({ params, locals }) => {
  if (!locals.user) return json({ error: "No autenticado" }, 401);
  const { error } = await locals.supabase.from("promo").delete().eq("id", params.id);
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  DELETE,
  GET,
  PATCH
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
