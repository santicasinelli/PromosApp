import { c as createComponent, a as renderComponent, r as renderTemplate, b as createAstro, m as maybeRenderHead } from '../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../chunks/Layout_R2K1juYd.mjs';
import { A as AuthForm } from '../chunks/AuthForm_CUqD9WAe.mjs';
export { renderers } from '../renderers.mjs';

const $$Astro = createAstro();
const $$Login = createComponent(($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Login;
  const redirectTo = Astro2.url.searchParams.get("redirect") || "/";
  if (Astro2.locals.user) {
    return Astro2.redirect(redirectTo);
  }
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": "Ingresar \u2014 PromosApp" }, { "default": ($$result2) => renderTemplate` ${maybeRenderHead()}<main class="flex flex-1 items-center justify-center px-4 py-12"> ${renderComponent($$result2, "AuthForm", AuthForm, { "client:load": true, "mode": "login", "redirectTo": redirectTo, "client:component-hydration": "load", "client:component-path": "D:/PromosApp/PromosApp/src/components/AuthForm.tsx", "client:component-export": "default" })} </main> ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/login.astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/login.astro";
const $$url = "/login";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Login,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
