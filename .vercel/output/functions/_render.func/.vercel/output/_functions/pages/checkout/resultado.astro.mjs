import { c as createComponent, a as renderComponent, r as renderTemplate, b as createAstro, m as maybeRenderHead } from '../../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../../chunks/Layout_DcKm7pZ2.mjs';
import { $ as $$Header } from '../../chunks/Header_DH2ZI1zK.mjs';
export { renderers } from '../../renderers.mjs';

const $$Astro = createAstro();
const $$Resultado = createComponent(($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Resultado;
  const estado = Astro2.url.searchParams.get("estado") ?? "pending";
  const copy = {
    success: {
      title: "\xA1Listo, tu pago se acredit\xF3! \u{1F389}",
      body: "Tu promoci\xF3n ya est\xE1 activa (puede tardar unos segundos en reflejarse mientras confirmamos el pago con Mercado Pago)."
    },
    failure: {
      title: "El pago no se pudo procesar",
      body: "No te preocupes, tu borrador sigue guardado. Pod\xE9s reintentar el pago cuando quieras desde tu Dashboard."
    },
    pending: {
      title: "Tu pago est\xE1 pendiente",
      body: "Mercado Pago todav\xEDa est\xE1 procesando el pago (com\xFAn en transferencias o efectivo). Te avisamos apenas se acredite."
    }
  };
  const { title, body } = copy[estado] ?? copy.pending;
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": `${title} \u2014 PromosApp` }, { "default": ($$result2) => renderTemplate` ${renderComponent($$result2, "Header", $$Header, {})} ${maybeRenderHead()}<main class="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center px-4 py-16 text-center"> <h1 class="font-display text-2xl font-bold">${title}</h1> <p class="mt-2 text-ink-soft">${body}</p> <a href="/seller/dashboard" class="btn-primary mt-6">Ir a Mis promociones</a> </main> ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/checkout/resultado.astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/checkout/resultado.astro";
const $$url = "/checkout/resultado";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Resultado,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
