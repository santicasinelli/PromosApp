import { c as createComponent, a as renderComponent, r as renderTemplate, b as createAstro, m as maybeRenderHead } from '../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../chunks/Layout_DcKm7pZ2.mjs';
import { $ as $$Header } from '../chunks/Header_DH2ZI1zK.mjs';
export { renderers } from '../renderers.mjs';

const $$Astro = createAstro();
const $$Mapa = createComponent(($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Mapa;
  const focusSellerId = Astro2.url.searchParams.get("seller") ?? void 0;
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": "Mapa de promociones \u2014 PromosApp", "hideFooter": true }, { "default": ($$result2) => renderTemplate` ${renderComponent($$result2, "Header", $$Header, {})} ${maybeRenderHead()}<main class="relative flex-1"> <div class="absolute inset-0"> ${renderComponent($$result2, "MapView", null, { "client:only": "react", "focusSellerId": focusSellerId, "client:component-hydration": "only", "client:component-path": "D:/PromosApp/PromosApp/src/components/MapView.tsx", "client:component-export": "default" })} </div> </main> ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/mapa.astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/mapa.astro";
const $$url = "/mapa";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Mapa,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
