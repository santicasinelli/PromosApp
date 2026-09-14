import { N as NO_CACHE_HEADERS } from '../../../chunks/cache_Dgh2hvvp.mjs';
export { renderers } from '../../../renderers.mjs';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", ...NO_CACHE_HEADERS }
});
const POST = async ({ locals, request }) => {
  if (!locals.user) return json({ error: "No autenticado" }, 401);
  const { comercioId } = await request.json();
  if (!comercioId) return json({ error: "Falta comercioId" }, 400);
  const { data: comercio, error: comercioError } = await locals.supabase.from("comercio").select("id, id_vendedor").eq("id", comercioId).eq("id_vendedor", locals.user.id).single();
  if (comercioError || !comercio) {
    return json({ error: "Comercio no encontrado o no autorizado" }, 404);
  }
  const { data: proPlan, error: planError } = await locals.supabase.from("plan").select("id").eq("tipo", "PRO").single();
  if (planError || !proPlan) {
    return json({ error: "Plan Pro no disponible" }, 500);
  }
  const { data: existingSub } = await locals.supabase.from("suscripcion").select("id").eq("id_vendedor", comercio.id_vendedor).eq("estado", "ACTIVE").maybeSingle();
  if (existingSub) {
    return json({ error: "Ya tenés un plan activo" }, 400);
  }
  const { error: subError } = await locals.supabase.from("suscripcion").insert({
    id_vendedor: comercio.id_vendedor,
    id_plan: proPlan.id,
    estado: "ACTIVE",
    inicio: (/* @__PURE__ */ new Date()).toISOString(),
    fin: null
    // sin fecha de fin hasta que se implemente pago
  });
  if (subError) {
    return json({ error: subError.message }, 500);
  }
  return json({ success: true });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
