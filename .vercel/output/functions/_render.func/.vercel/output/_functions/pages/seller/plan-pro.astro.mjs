import { c as createComponent, a as renderComponent, r as renderTemplate, b as createAstro, m as maybeRenderHead } from '../../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../../chunks/Layout_R2K1juYd.mjs';
import { $ as $$Header } from '../../chunks/Header_Te8iKkjd.mjs';
import { jsxs, jsx } from 'react/jsx-runtime';
import { useState } from 'react';
import { g as getOwnSeller } from '../../chunks/sellerAuth_CuvYuoBl.mjs';
export { renderers } from '../../renderers.mjs';

function PlanProContent({ isPro, comercioId }) {
  const [loading, setLoading] = useState(false);
  const handleUpgrade = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/seller/upgrade-pro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comercioId })
      });
      const data = await response.json();
      if (data.success) {
        window.location.reload();
      } else {
        alert(data.error || "Error al activar Plan Pro");
      }
    } catch (err) {
      alert("Error al procesar la solicitud");
    } finally {
      setLoading(false);
    }
  };
  return /* @__PURE__ */ jsxs("div", { className: "mx-auto max-w-4xl px-4 py-12", children: [
    /* @__PURE__ */ jsxs("div", { className: "text-center mb-12", children: [
      /* @__PURE__ */ jsx("h1", { className: "text-4xl font-bold text-gray-900 mb-4", children: "Plan Pro para tu comercio" }),
      /* @__PURE__ */ jsx("p", { className: "text-xl text-gray-600", children: "Llevá tu negocio al siguiente nivel con herramientas avanzadas" })
    ] }),
    isPro ? /* @__PURE__ */ jsxs("div", { className: "bg-green-50 border border-green-200 rounded-lg p-8 text-center", children: [
      /* @__PURE__ */ jsx("div", { className: "inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4", children: /* @__PURE__ */ jsx("svg", { className: "w-8 h-8 text-green-600", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M5 13l4 4L19 7" }) }) }),
      /* @__PURE__ */ jsx("h2", { className: "text-2xl font-bold text-green-900 mb-2", children: "¡Ya tenés Plan Pro!" }),
      /* @__PURE__ */ jsx("p", { className: "text-green-700 mb-6", children: "Estás aprovechando todos los beneficios del plan." }),
      /* @__PURE__ */ jsx("a", { href: "/seller/dashboard", className: "btn-primary inline-block", children: "Ir al dashboard" })
    ] }) : /* @__PURE__ */ jsxs("div", { className: "grid md:grid-cols-2 gap-8", children: [
      /* @__PURE__ */ jsxs("div", { className: "bg-white rounded-lg shadow-lg p-8 border-2 border-gray-200", children: [
        /* @__PURE__ */ jsx("h2", { className: "text-2xl font-bold text-gray-900 mb-2", children: "Plan Gratuito" }),
        /* @__PURE__ */ jsxs("div", { className: "text-4xl font-bold text-gray-900 mb-6", children: [
          "$0",
          /* @__PURE__ */ jsx("span", { className: "text-lg font-normal text-gray-600", children: "/mes" })
        ] }),
        /* @__PURE__ */ jsxs("ul", { className: "space-y-3 mb-8", children: [
          /* @__PURE__ */ jsxs("li", { className: "flex items-start", children: [
            /* @__PURE__ */ jsx("svg", { className: "w-5 h-5 text-red-400 mr-2 mt-0.5 shrink-0", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }),
            /* @__PURE__ */ jsx("span", { className: "text-gray-500", children: "Promociones sin costo" })
          ] }),
          /* @__PURE__ */ jsxs("li", { className: "flex items-start", children: [
            /* @__PURE__ */ jsx("svg", { className: "w-5 h-5 text-green-500 mr-2 mt-0.5 shrink-0", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M5 13l4 4L19 7" }) }),
            /* @__PURE__ */ jsx("span", { className: "text-gray-700", children: "3 promociones activas simultáneas" })
          ] }),
          /* @__PURE__ */ jsxs("li", { className: "flex items-start", children: [
            /* @__PURE__ */ jsx("svg", { className: "w-5 h-5 text-green-500 mr-2 mt-0.5 shrink-0", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M5 13l4 4L19 7" }) }),
            /* @__PURE__ */ jsxs("span", { className: "text-gray-700", children: [
              /* @__PURE__ */ jsx("strong", { children: "Promociones destacadas" }),
              " en la home"
            ] })
          ] }),
          /* @__PURE__ */ jsxs("li", { className: "flex items-start", children: [
            /* @__PURE__ */ jsx("svg", { className: "w-5 h-5 text-green-500 mr-2 mt-0.5 shrink-0", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M5 13l4 4L19 7" }) }),
            /* @__PURE__ */ jsxs("span", { className: "text-gray-700", children: [
              /* @__PURE__ */ jsx("strong", { children: "Publicación en Instagram" }),
              " automática"
            ] })
          ] })
        ] }),
        /* @__PURE__ */ jsx("button", { disabled: true, className: "w-full py-3 px-4 bg-gray-100 text-gray-500 rounded-lg font-medium", children: "Plan actual" })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "bg-white rounded-lg shadow-2xl p-8 border-2 border-purple-500 relative", children: [
        /* @__PURE__ */ jsx("div", { className: "absolute -top-4 left-1/2 transform -translate-x-1/2 bg-purple-600 text-white px-4 py-1 rounded-full text-sm font-semibold", children: "RECOMENDADO" }),
        /* @__PURE__ */ jsx("h2", { className: "text-2xl font-bold text-gray-900 mb-2", children: "Plan Pro" }),
        /* @__PURE__ */ jsxs("div", { className: "text-4xl font-bold text-purple-600 mb-6", children: [
          "$24.999",
          /* @__PURE__ */ jsx("span", { className: "text-lg font-normal text-gray-600", children: "/mes" })
        ] }),
        /* @__PURE__ */ jsxs("ul", { className: "space-y-3 mb-8", children: [
          /* @__PURE__ */ jsxs("li", { className: "flex items-start", children: [
            /* @__PURE__ */ jsx("svg", { className: "w-5 h-5 text-purple-500 mr-2 mt-0.5 shrink-0", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M5 13l4 4L19 7" }) }),
            /* @__PURE__ */ jsx("span", { className: "text-gray-700", children: "Promociones sin costo" })
          ] }),
          /* @__PURE__ */ jsxs("li", { className: "flex items-start", children: [
            /* @__PURE__ */ jsx("svg", { className: "w-5 h-5 text-purple-500 mr-2 mt-0.5 shrink-0", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M5 13l4 4L19 7" }) }),
            /* @__PURE__ */ jsxs("span", { className: "text-gray-700", children: [
              /* @__PURE__ */ jsx("strong", { children: "10 promociones" }),
              " activas simultáneas"
            ] })
          ] }),
          /* @__PURE__ */ jsxs("li", { className: "flex items-start", children: [
            /* @__PURE__ */ jsx("svg", { className: "w-5 h-5 text-purple-500 mr-2 mt-0.5 shrink-0", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M5 13l4 4L19 7" }) }),
            /* @__PURE__ */ jsx("span", { className: "text-gray-700", children: /* @__PURE__ */ jsx("strong", { children: "Soporte prioritario" }) })
          ] }),
          /* @__PURE__ */ jsxs("li", { className: "flex items-start", children: [
            /* @__PURE__ */ jsx("svg", { className: "w-5 h-5 text-purple-500 mr-2 mt-0.5 shrink-0", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M5 13l4 4L19 7" }) }),
            /* @__PURE__ */ jsxs("span", { className: "text-gray-700", children: [
              /* @__PURE__ */ jsx("strong", { children: "Promociones destacadas" }),
              " en la home"
            ] })
          ] }),
          /* @__PURE__ */ jsxs("li", { className: "flex items-start", children: [
            /* @__PURE__ */ jsx("svg", { className: "w-5 h-5 text-purple-500 mr-2 mt-0.5 shrink-0", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M5 13l4 4L19 7" }) }),
            /* @__PURE__ */ jsxs("span", { className: "text-gray-700", children: [
              /* @__PURE__ */ jsx("strong", { children: "Publicación en Instagram" }),
              " automática"
            ] })
          ] })
        ] }),
        /* @__PURE__ */ jsx(
          "button",
          {
            onClick: handleUpgrade,
            disabled: loading,
            className: "w-full py-3 px-4 bg-purple-600 text-white rounded-lg font-semibold hover:bg-purple-700 disabled:bg-gray-400 transition-colors",
            children: loading ? "Procesando..." : "Mejorar a Plan Pro"
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "mt-12 bg-blue-50 border border-blue-200 rounded-lg p-8", children: [
      /* @__PURE__ */ jsx("h3", { className: "text-xl font-bold text-blue-900 mb-4", children: "¿Por qué Plan Pro?" }),
      /* @__PURE__ */ jsxs("div", { className: "grid md:grid-cols-3 gap-6", children: [
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("div", { className: "w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-3", children: /* @__PURE__ */ jsx("svg", { className: "w-6 h-6 text-blue-600", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" }) }) }),
          /* @__PURE__ */ jsx("h4", { className: "font-semibold text-blue-900 mb-1", children: "Más visibilidad" }),
          /* @__PURE__ */ jsx("p", { className: "text-sm text-blue-700", children: "Tus promociones destacadas aparecen primero, atrayendo más clientes." })
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("div", { className: "w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-3", children: /* @__PURE__ */ jsx("svg", { className: "w-6 h-6 text-blue-600", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" }) }) }),
          /* @__PURE__ */ jsx("h4", { className: "font-semibold text-blue-900 mb-1", children: "Analytics avanzados" }),
          /* @__PURE__ */ jsx("p", { className: "text-sm text-blue-700", children: "Entendé el comportamiento de tus clientes y optimizá tus promociones." })
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("div", { className: "w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-3", children: /* @__PURE__ */ jsx("svg", { className: "w-6 h-6 text-blue-600", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" }) }) }),
          /* @__PURE__ */ jsx("h4", { className: "font-semibold text-blue-900 mb-1", children: "ROI garantizado" }),
          /* @__PURE__ */ jsx("p", { className: "text-sm text-blue-700", children: "Con más clientes y promociones destacadas, recuperás la inversión en días." })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsx("div", { className: "mt-8 text-center", children: /* @__PURE__ */ jsx("a", { href: "/seller/dashboard", className: "text-gray-600 hover:text-gray-800", children: "← Volver al dashboard" }) })
  ] });
}

const $$Astro = createAstro();
const $$PlanPro = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$PlanPro;
  const { user, supabase } = Astro2.locals;
  const seller = await getOwnSeller(supabase, user.id);
  if (!seller) {
    return Astro2.redirect("/seller/nuevo-comercio");
  }
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": "Plan Pro \u2014 PromosApp" }, { "default": async ($$result2) => renderTemplate` ${renderComponent($$result2, "Header", $$Header, {})} ${maybeRenderHead()}<main class="flex-1 bg-sand-50"> ${renderComponent($$result2, "PlanProContent", PlanProContent, { "client:load": true, "isPro": seller.is_pro, "comercioId": seller.id, "client:component-hydration": "load", "client:component-path": "D:/PromosApp/PromosApp/src/components/PlanProContent.tsx", "client:component-export": "default" })} </main> ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/seller/plan-pro.astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/seller/plan-pro.astro";
const $$url = "/seller/plan-pro";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$PlanPro,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
