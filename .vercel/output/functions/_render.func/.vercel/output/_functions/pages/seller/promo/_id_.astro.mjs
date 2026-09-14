import { c as createComponent, a as renderComponent, r as renderTemplate, b as createAstro, m as maybeRenderHead } from '../../../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../../../chunks/Layout_R2K1juYd.mjs';
import { $ as $$Header } from '../../../chunks/Header_Te8iKkjd.mjs';
import { P as PromoEditor } from '../../../chunks/PromoEditor_DaUK81AE.mjs';
import { g as getOwnSeller } from '../../../chunks/sellerAuth_CuvYuoBl.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro();
const $$id = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$id;
  const { user, supabase } = Astro2.locals;
  const { id } = Astro2.params;
  const seller = await getOwnSeller(supabase, user.id);
  if (!seller) return Astro2.redirect("/seller/nuevo-comercio");
  const { data: promo } = await supabase.from("promo").select("id").eq("id", id).maybeSingle();
  if (!promo) return new Response(null, { status: 404 });
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": "Editar publicaci\xF3n \u2014 PromosApp" }, { "default": async ($$result2) => renderTemplate` ${renderComponent($$result2, "Header", $$Header, {})} ${maybeRenderHead()}<main class="flex-1"> ${renderComponent($$result2, "PromoEditor", PromoEditor, { "client:load": true, "promoId": id, "businessName": seller.business_name, "client:component-hydration": "load", "client:component-path": "D:/PromosApp/PromosApp/src/components/PromoEditor.tsx", "client:component-export": "default" })} </main> ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/seller/promo/[id].astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/seller/promo/[id].astro";
const $$url = "/seller/promo/[id]";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$id,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
