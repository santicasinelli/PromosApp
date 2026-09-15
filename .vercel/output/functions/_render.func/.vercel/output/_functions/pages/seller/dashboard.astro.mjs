import { c as createComponent, a as renderComponent, r as renderTemplate, b as createAstro, m as maybeRenderHead } from '../../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../../chunks/Layout_DcKm7pZ2.mjs';
import { $ as $$Header } from '../../chunks/Header_DH2ZI1zK.mjs';
import { jsxs, jsx, Fragment } from 'react/jsx-runtime';
import { useState, useEffect } from 'react';
import { g as getOwnSeller } from '../../chunks/sellerAuth_CuvYuoBl.mjs';
export { renderers } from '../../renderers.mjs';

const TABS = [
  { key: "ACTIVE_PUBLISHED", label: "Publicadas" },
  { key: "DRAFT", label: "Borradores" },
  { key: "FINISHED", label: "Finalizadas" }
];
const fmt = (n) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
function SellerDashboard({ isPro, comercioId, onboardingComplete }) {
  const [tab, setTab] = useState("DRAFT");
  const [promos, setPromos] = useState([]);
  const [loading, setLoading] = useState(true);
  function load() {
    setLoading(true);
    fetch("/api/seller/promos").then((r) => r.json()).then((data) => setPromos(data.promos ?? [])).finally(() => setLoading(false));
  }
  useEffect(load, []);
  async function handleDelete(id) {
    if (!confirm("¿Borrar esta publicación? No se puede deshacer.")) return;
    await fetch(`/api/seller/promos/${id}`, { method: "DELETE" });
    setPromos((prev) => prev.filter((p) => p.id !== id));
  }
  const visible = tab === "ACTIVE_PUBLISHED" ? promos.filter((p) => p.estado === "PUBLISHED" || p.estado === "ACTIVE") : promos.filter((p) => p.estado === tab);
  const activeCount = promos.filter((p) => p.estado === "PUBLISHED" || p.estado === "ACTIVE").length;
  const hasNoPromos = promos.length === 0;
  return /* @__PURE__ */ jsxs("div", { className: "mx-auto max-w-4xl px-4 py-8", children: [
    !onboardingComplete && /* @__PURE__ */ jsxs("div", { className: "mb-6 rounded-lg bg-amber-50 border border-amber-200 p-4 flex items-center justify-between", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("h3", { className: "font-medium text-amber-900", children: "Tu perfil de comercio está incompleto" }),
        /* @__PURE__ */ jsx("p", { className: "text-sm text-amber-700 mt-1", children: "Completá la información para que tus clientes te encuentren más fácil." })
      ] }),
      /* @__PURE__ */ jsx("a", { href: "/seller/onboarding", className: "btn-primary shrink-0 ml-4", children: "Completar" })
    ] }),
    !isPro && /* @__PURE__ */ jsxs("div", { className: "mb-6 rounded-lg bg-purple-50 border border-purple-200 p-4 flex items-center justify-between", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("h3", { className: "font-medium text-purple-900", children: "Potenciá tu comercio con Plan Pro" }),
        /* @__PURE__ */ jsx("p", { className: "text-sm text-purple-700 mt-1", children: "Promociones destacadas, analytics avanzados y más visibilidad." })
      ] }),
      /* @__PURE__ */ jsx("a", { href: "/seller/plan-pro", className: "btn-primary bg-purple-600 hover:bg-purple-700 shrink-0 ml-4", children: "Conocer más" })
    ] }),
    hasNoPromos && onboardingComplete && /* @__PURE__ */ jsxs("div", { className: "mb-6 rounded-lg bg-green-50 border border-green-200 p-6 text-center", children: [
      /* @__PURE__ */ jsx("h3", { className: "text-xl font-bold text-green-900", children: "¡Tu comercio está listo para empezar!" }),
      /* @__PURE__ */ jsx("p", { className: "text-green-700 mt-2", children: "Creá tu primera promoción y empezá a atraer clientes." }),
      /* @__PURE__ */ jsx("a", { href: `/seller/promo/nuevo?comercio=${comercioId}`, className: "btn-primary mt-4 inline-block", children: "Crear mi primera promoción" })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("h1", { className: "font-display text-2xl font-bold", children: "Mis promociones" }),
        isPro && /* @__PURE__ */ jsxs("p", { className: "text-sm text-moss", children: [
          "Plan Pro activo · ",
          activeCount,
          "/10 promos activas simultáneas"
        ] })
      ] }),
      /* @__PURE__ */ jsx("a", { href: `/seller/promo/nuevo?comercio=${comercioId}`, className: "btn-primary", children: "+ Crear Publicación" })
    ] }),
    /* @__PURE__ */ jsx("div", { className: "mb-5 flex gap-1 border-b border-sand-300", children: TABS.map((t) => /* @__PURE__ */ jsxs(
      "button",
      {
        onClick: () => setTab(t.key),
        className: `border-b-2 px-4 py-2 text-sm font-medium transition-colors ${tab === t.key ? "border-brand text-brand" : "border-transparent text-ink-soft hover:text-ink"}`,
        children: [
          t.label,
          " ",
          t.key === "ACTIVE_PUBLISHED" ? `(${activeCount})` : ""
        ]
      },
      t.key
    )) }),
    loading ? /* @__PURE__ */ jsx("div", { className: "grid gap-3 sm:grid-cols-2", children: [0, 1].map((i) => /* @__PURE__ */ jsx("div", { className: "h-24 animate-pulse rounded-card bg-sand-200" }, i)) }) : visible.length === 0 ? /* @__PURE__ */ jsxs("p", { className: "text-sm text-ink-soft", children: [
      tab === "DRAFT" && "No tenés borradores. Arrancá una nueva publicación cuando quieras.",
      tab === "ACTIVE_PUBLISHED" && "No tenés promos publicadas ahora mismo.",
      tab === "FINISHED" && "Todavía no se te finalizó ninguna promo."
    ] }) : /* @__PURE__ */ jsx("div", { className: "grid gap-3 sm:grid-cols-2", children: visible.map((p) => /* @__PURE__ */ jsxs("div", { className: "flex gap-3 rounded-card bg-white p-3 shadow-card", children: [
      /* @__PURE__ */ jsx("div", { className: "h-20 w-20 shrink-0 overflow-hidden rounded-card bg-sand-200", children: p.image_url && /* @__PURE__ */ jsx("img", { src: p.image_url, alt: "", className: "h-full w-full object-cover" }) }),
      /* @__PURE__ */ jsxs("div", { className: "min-w-0 flex-1", children: [
        /* @__PURE__ */ jsx("h3", { className: "truncate font-medium", children: p.nombre }),
        p.precio != null && /* @__PURE__ */ jsx("p", { className: "font-display font-bold text-brand", children: fmt(p.precio) }),
        p.estado === "PUBLISHED" && /* @__PURE__ */ jsxs(Fragment, { children: [
          /* @__PURE__ */ jsx("span", { className: "inline-block mt-0.5 rounded-full bg-brand-light/50 px-2 py-0.5 text-xs font-medium text-brand-dark", children: "Publicada" }),
          p.fechas && p.fechas.length > 0 && /* @__PURE__ */ jsxs("p", { className: "text-xs text-ink-soft mt-0.5", children: [
            "Días activos: ",
            p.fechas.map((f) => {
              const [y, m, d] = f.split("-").map(Number);
              return `${d}/${m}`;
            }).join(", ")
          ] })
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "mt-1 flex gap-3 text-sm", children: [
          p.estado === "DRAFT" && /* @__PURE__ */ jsxs(Fragment, { children: [
            /* @__PURE__ */ jsx("a", { href: `/seller/promo/${p.id}`, className: "font-medium text-brand hover:underline", children: "Continuar editando" }),
            /* @__PURE__ */ jsx("a", { href: `/checkout?promo=${p.id}`, className: "font-medium text-moss hover:underline", children: "Publicar" }),
            /* @__PURE__ */ jsx("button", { onClick: () => handleDelete(p.id), className: "text-ink-soft hover:text-brand-dark", children: "Borrar" })
          ] }),
          p.estado === "PUBLISHED" && /* @__PURE__ */ jsx("a", { href: `/seller/promo/${p.id}`, className: "font-medium text-brand hover:underline", children: "Ver detalle" }),
          p.estado === "ACTIVE" && /* @__PURE__ */ jsx("a", { href: `/seller/promo/${p.id}`, className: "font-medium text-brand hover:underline", children: "Ver detalle" })
        ] })
      ] })
    ] }, p.id)) })
  ] });
}

async function getOnboardingStatus(supabase, comercioId) {
  const [{ data: comercio }, { data: contactos }, { data: horarios }] = await Promise.all([
    supabase.from("comercio").select("descripcion, logo_path").eq("id", comercioId).single(),
    supabase.from("comercio_contacto").select("id").eq("id_comercio", comercioId),
    supabase.from("comercio_horario").select("id").eq("id_comercio", comercioId)
  ]);
  const needsDescripcion = !comercio?.descripcion;
  const needsContactos = !contactos || contactos.length === 0;
  const needsHorarios = !horarios || horarios.length === 0;
  const totalSteps = 3;
  const completedSteps = [needsDescripcion, needsContactos, needsHorarios].filter((x) => !x).length;
  return {
    needsDescripcion,
    needsContactos,
    needsHorarios,
    isComplete: completedSteps === totalSteps,
    progress: Math.round(completedSteps / totalSteps * 100)
  };
}

const $$Astro = createAstro();
const $$Dashboard = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Dashboard;
  const { user, supabase } = Astro2.locals;
  const seller = await getOwnSeller(supabase, user.id);
  if (!seller) {
    return Astro2.redirect("/seller/nuevo-comercio");
  }
  const onboarding = await getOnboardingStatus(supabase, seller.id);
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": "Mis promociones \u2014 PromosApp" }, { "default": async ($$result2) => renderTemplate` ${renderComponent($$result2, "Header", $$Header, {})} ${maybeRenderHead()}<main class="flex-1"> ${!onboarding.isComplete && renderTemplate`<a href="/seller/onboarding" class="block bg-amber-50 border-b border-amber-200 px-4 py-3 text-center text-sm text-amber-900 hover:bg-amber-100 transition-colors"> <span class="font-medium">Completá tu perfil de comercio (${onboarding.progress}% listo)</span> <span class="text-amber-700"> →</span> </a>`} ${renderComponent($$result2, "SellerDashboard", SellerDashboard, { "client:load": true, "isPro": seller.is_pro, "comercioId": seller.id, "onboardingComplete": onboarding.isComplete, "client:component-hydration": "load", "client:component-path": "D:/PromosApp/PromosApp/src/components/SellerDashboard.tsx", "client:component-export": "default" })} </main> ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/seller/dashboard.astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/seller/dashboard.astro";
const $$url = "/seller/dashboard";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Dashboard,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
