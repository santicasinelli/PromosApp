import { c as createComponent, a as renderComponent, r as renderTemplate, b as createAstro, m as maybeRenderHead } from '../../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../../chunks/Layout_DcKm7pZ2.mjs';
import { $ as $$Header } from '../../chunks/Header_DH2ZI1zK.mjs';
export { renderers } from '../../renderers.mjs';

const $$Astro = createAstro();
const $$Ajustes = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Ajustes;
  const { user, supabase } = Astro2.locals;
  const { data: usuario } = await supabase.from("usuario").select("nombre, apellido, tipo, ciudad:ciudad ( nombre )").eq("id", user.id).maybeSingle();
  const fullName = usuario ? `${usuario.nombre} ${usuario.apellido}`.trim() : null;
  const isSeller = usuario?.tipo === "V" || usuario?.tipo === "A";
  const cityName = usuario?.ciudad?.nombre ?? null;
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": "Ajustes de cuenta \u2014 PromosApp" }, { "default": async ($$result2) => renderTemplate` ${renderComponent($$result2, "Header", $$Header, {})} ${maybeRenderHead()}<main class="mx-auto max-w-md flex-1 px-4 py-10"> <h1 class="font-display text-2xl font-bold">Tu cuenta</h1> <div class="mt-6 card p-5"> <p class="text-sm text-ink-soft">Nombre</p> <p class="font-medium">${fullName ?? "\u2014"}</p> <p class="mt-3 text-sm text-ink-soft">Email</p> <p class="font-medium">${user.email}</p> <p class="mt-3 text-sm text-ink-soft">Ciudad</p> <p class="font-medium">${cityName ?? "\u2014"}</p> </div> ${isSeller && renderTemplate`<a href="/seller/dashboard" class="btn-primary mt-4 w-full">
Ir a mi Dashboard de vendedor
</a>`} <button id="logout-btn" class="btn-secondary mt-4 w-full">Cerrar sesión</button> </main>  ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/cuenta/ajustes.astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/cuenta/ajustes.astro";
const $$url = "/cuenta/ajustes";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Ajustes,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
