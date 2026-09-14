import { N as NO_CACHE_HEADERS } from '../../chunks/cache_Dgh2hvvp.mjs';
import { m as mapEmbeddedPromo } from '../../chunks/promos_BzZZS8yc.mjs';
export { renderers } from '../../renderers.mjs';

const FAVORITE_FIELDS = `
  promo:promo (
    id, nombre, precio,
    comercio:comercio ( id, nombre, direccion:direccion ( ciudad:ciudad ( nombre ) ) ),
    promo_imagen ( path, orden ),
    promo_publicacion ( destacar, publicar_instagram )
  )
`;
const GET = async ({ locals }) => {
  const { user, supabase } = locals;
  if (!user) {
    return new Response(JSON.stringify({ authenticated: false, favorites: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...NO_CACHE_HEADERS }
    });
  }
  const { data, error } = await supabase.from("favorito").select(FAVORITE_FIELDS).eq("id_usuario", user.id).limit(12);
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...NO_CACHE_HEADERS }
    });
  }
  const favorites = (data ?? []).map((f) => f.promo).filter((p) => !!p).map(mapEmbeddedPromo);
  return new Response(JSON.stringify({ authenticated: true, favorites }), {
    status: 200,
    headers: { "Content-Type": "application/json", ...NO_CACHE_HEADERS }
  });
};
const POST = async ({ request, locals }) => {
  const { user, supabase } = locals;
  if (!user) {
    return new Response(JSON.stringify({ error: "No autenticado" }), { status: 401 });
  }
  const { promo_id, action } = await request.json();
  if (action === "remove") {
    await supabase.from("favorito").delete().eq("id_usuario", user.id).eq("id_promo", promo_id);
  } else {
    await supabase.from("favorito").upsert(
      { id_usuario: user.id, id_promo: promo_id, created_at: (/* @__PURE__ */ new Date()).toISOString() },
      { onConflict: "id_usuario,id_promo" }
    );
  }
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json", ...NO_CACHE_HEADERS }
  });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET,
  POST
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
