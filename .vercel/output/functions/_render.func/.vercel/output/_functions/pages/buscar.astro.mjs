import { c as createComponent, a as renderComponent, r as renderTemplate, m as maybeRenderHead } from '../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../chunks/Layout_DcKm7pZ2.mjs';
import { $ as $$Header } from '../chunks/Header_DH2ZI1zK.mjs';
import { jsx, jsxs } from 'react/jsx-runtime';
import { useState, useEffect } from 'react';
import { P as PromoCardReact } from '../chunks/PromoCardReact_9yuZufRT.mjs';
export { renderers } from '../renderers.mjs';

function SearchResults() {
  const [city, setCity] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useState({
    q: null,
    categoria: null
  });
  useEffect(() => {
    const url = new URL(window.location.href);
    setParams({ q: url.searchParams.get("q"), categoria: url.searchParams.get("categoria") });
    const cookieMatch = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
    setCity(cookieMatch ? decodeURIComponent(cookieMatch[1]) : localStorage.getItem("promosapp_city"));
  }, []);
  useEffect(() => {
    if (!city) return;
    const qs = new URLSearchParams({ ciudad: city });
    if (params.q) qs.set("q", params.q);
    if (params.categoria) qs.set("categoria", params.categoria);
    setLoading(true);
    fetch(`/api/search?${qs.toString()}`).then((r) => r.json()).then((data) => setResults(Array.isArray(data) ? data : [])).finally(() => setLoading(false));
  }, [city, params]);
  if (!city) {
    return /* @__PURE__ */ jsx("div", { className: "grid min-h-[40vh] place-items-center px-4 text-center text-ink-soft", children: "Elegí tu ciudad para poder buscar promociones." });
  }
  return /* @__PURE__ */ jsxs("div", { className: "mx-auto max-w-6xl px-4 py-6", children: [
    /* @__PURE__ */ jsx("h1", { className: "mb-4 text-lg font-semibold", children: params.q ? `Resultados para "${params.q}"` : params.categoria ? "Resultados por categoría" : "Todas las promos" }),
    loading ? /* @__PURE__ */ jsx("div", { className: "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4", children: [0, 1, 2, 3, 4, 5].map((i) => /* @__PURE__ */ jsx("div", { className: "h-52 animate-pulse rounded-card bg-sand-200" }, i)) }) : results.length > 0 ? /* @__PURE__ */ jsx("div", { className: "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4", children: results.map((p) => /* @__PURE__ */ jsx(PromoCardReact, { promo: p }, p.id)) }) : /* @__PURE__ */ jsx("p", { className: "text-sm text-ink-soft", children: "No encontramos promociones que coincidan con tu búsqueda." })
  ] });
}

const $$Buscar = createComponent(($$result, $$props, $$slots) => {
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": "Buscar promociones \u2014 PromosApp" }, { "default": ($$result2) => renderTemplate` ${renderComponent($$result2, "Header", $$Header, {})} ${maybeRenderHead()}<main class="flex-1"> ${renderComponent($$result2, "SearchResults", SearchResults, { "client:load": true, "client:component-hydration": "load", "client:component-path": "D:/PromosApp/PromosApp/src/components/SearchResults.tsx", "client:component-export": "default" })} </main> ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/buscar.astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/buscar.astro";
const $$url = "/buscar";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Buscar,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
