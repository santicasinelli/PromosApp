import { c as createComponent, m as maybeRenderHead, r as renderTemplate, d as addAttribute, b as createAstro, a as renderComponent } from '../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../chunks/Layout_R2K1juYd.mjs';
import { $ as $$Header } from '../chunks/Header_Te8iKkjd.mjs';
import 'clsx';
import { jsx, jsxs, Fragment } from 'react/jsx-runtime';
import { useState, useEffect } from 'react';
import { P as PromoCardReact } from '../chunks/PromoCardReact_9yuZufRT.mjs';
import { g as getCategories } from '../chunks/promos_BzZZS8yc.mjs';
import { p as publicCacheHeaders } from '../chunks/cache_Dgh2hvvp.mjs';
export { renderers } from '../renderers.mjs';

const $$FilterBar = createComponent(($$result, $$props, $$slots) => {
  const quickFilters = ["Hoy", "Gratis para retirar", "Delivery", "2x1", "Cerca tuyo"];
  return renderTemplate`${maybeRenderHead()}<div class="border-b border-sand-300 bg-white"> <div class="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-2.5"> ${quickFilters.map((f) => renderTemplate`<button type="button" class="shrink-0 rounded-full bg-sand-200 px-3.5 py-1.5 text-sm text-ink-soft transition-colors hover:bg-sand-300"> ${f} </button>`)} <button type="button" id="open-filters" class="ml-auto flex shrink-0 items-center gap-1.5 rounded-full border border-sand-300 px-3.5 py-1.5 text-sm font-medium text-ink hover:border-brand hover:text-brand"> <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4"> <path d="M4 6h16M7 12h10M10 18h4"></path> </svg>
Ajustes de filtro
</button> </div> </div>`;
}, "D:/PromosApp/PromosApp/src/components/FilterBar.astro", void 0);

const $$Astro$1 = createAstro();
const $$CategoryPills = createComponent(($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro$1, $$props, $$slots);
  Astro2.self = $$CategoryPills;
  const { categories } = Astro2.props;
  return renderTemplate`${maybeRenderHead()}<section aria-label="Categorías" class="mx-auto max-w-6xl px-4 py-4"> <div class="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"> ${categories.map((c) => renderTemplate`<a${addAttribute(`/buscar?categoria=${c.id}`, "href")} class="shrink-0 rounded-full border border-sand-300 bg-white px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-brand hover:text-brand"> ${c.nombre} </a>`)} </div> </section>`;
}, "D:/PromosApp/PromosApp/src/components/CategoryPills.astro", void 0);

const EMPTY = { exclusive: [], featured: [], nearby: [], all: [] };
function Row({
  title,
  promos,
  emptyMessage
}) {
  return /* @__PURE__ */ jsxs("section", { className: "mx-auto max-w-6xl px-4 py-5", children: [
    /* @__PURE__ */ jsx("h2", { className: "mb-3 text-lg font-semibold", children: title }),
    promos.length > 0 ? /* @__PURE__ */ jsx("div", { className: "-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", children: promos.map((p) => /* @__PURE__ */ jsx("div", { className: "w-64 shrink-0 snap-start", children: /* @__PURE__ */ jsx(PromoCardReact, { promo: p }) }, p.id)) }) : /* @__PURE__ */ jsx("p", { className: "text-sm text-ink-soft", children: emptyMessage })
  ] });
}
function SkeletonRow() {
  return /* @__PURE__ */ jsxs("section", { className: "mx-auto max-w-6xl px-4 py-5", children: [
    /* @__PURE__ */ jsx("div", { className: "mb-3 h-5 w-40 animate-pulse rounded bg-sand-300" }),
    /* @__PURE__ */ jsx("div", { className: "flex gap-3 overflow-hidden", children: [0, 1, 2, 3].map((i) => /* @__PURE__ */ jsx("div", { className: "h-52 w-64 shrink-0 animate-pulse rounded-card bg-sand-200" }, i)) })
  ] });
}
function HomeSections() {
  const [city, setCity] = useState(null);
  const [sections, setSections] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const cookieMatch = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
    const resolvedCity = cookieMatch ? decodeURIComponent(cookieMatch[1]) : localStorage.getItem("promosapp_city");
    setCity(resolvedCity);
  }, []);
  useEffect(() => {
    if (!city) return;
    let coords = null;
    try {
      const raw = localStorage.getItem("promosapp_coords");
      if (raw) coords = JSON.parse(raw);
    } catch {
    }
    const params = new URLSearchParams({ ciudad: city });
    if (coords) {
      params.set("lat", String(coords.lat));
      params.set("lon", String(coords.lon));
    }
    setLoading(true);
    fetch(`/api/promos?${params.toString()}`).then((r) => r.json()).then((data) => setSections(data)).catch(() => setSections(EMPTY)).finally(() => setLoading(false));
  }, [city]);
  if (!city) {
    return /* @__PURE__ */ jsx("div", { className: "grid min-h-[40vh] place-items-center px-4 text-center text-ink-soft", children: "Elegí tu ciudad para ver las promociones disponibles." });
  }
  if (loading) {
    return /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx(SkeletonRow, {}),
      /* @__PURE__ */ jsx(SkeletonRow, {})
    ] });
  }
  return /* @__PURE__ */ jsxs(Fragment, { children: [
    /* @__PURE__ */ jsx(
      Row,
      {
        title: "Promos exclusivas de la app",
        promos: sections.exclusive,
        emptyMessage: "Todavía no hay promos exclusivas en tu ciudad."
      }
    ),
    /* @__PURE__ */ jsx(
      Row,
      {
        title: "Destacadas del día",
        promos: sections.featured,
        emptyMessage: "Sin destacadas por ahora."
      }
    ),
    /* @__PURE__ */ jsx(
      Row,
      {
        title: "Más cercanas a ti",
        promos: sections.nearby,
        emptyMessage: "Activá tu ubicación para ver promos cerca tuyo."
      }
    ),
    /* @__PURE__ */ jsx(
      Row,
      {
        title: `Todas las promos en ${city}`,
        promos: sections.all,
        emptyMessage: "Todavía no hay promociones activas en tu ciudad."
      }
    )
  ] });
}

function FavoritesSection() {
  const [state, setState] = useState({ loading: true, authenticated: false, favorites: [] });
  useEffect(() => {
    fetch("/api/favorites").then((r) => r.json()).then((data) => setState({ loading: false, authenticated: data.authenticated, favorites: data.favorites ?? [] })).catch(() => setState({ loading: false, authenticated: false, favorites: [] }));
  }, []);
  if (state.loading) return null;
  if (!state.authenticated) {
    return /* @__PURE__ */ jsx("section", { className: "mx-auto max-w-6xl px-4 py-2", children: /* @__PURE__ */ jsx("a", { href: "/login", className: "text-sm font-medium text-brand hover:underline", children: "Iniciá sesión para ver y guardar tus favoritas →" }) });
  }
  if (state.favorites.length === 0) return null;
  return /* @__PURE__ */ jsxs("section", { className: "mx-auto max-w-6xl px-4 py-5", children: [
    /* @__PURE__ */ jsx("h2", { className: "mb-3 text-lg font-semibold", children: "Favoritas" }),
    /* @__PURE__ */ jsx("div", { className: "-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", children: state.favorites.map((p) => /* @__PURE__ */ jsx("div", { className: "w-64 shrink-0 snap-start", children: /* @__PURE__ */ jsx(PromoCardReact, { promo: p }) }, p.id)) })
  ] });
}

const $$Astro = createAstro();
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const categories = await getCategories(Astro2.locals.supabase);
  Astro2.response.headers.set("Cache-Control", publicCacheHeaders(3600, 86400)["Cache-Control"]);
  const cityHint = Astro2.cookies.get("promosapp_city")?.value ?? null;
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": "PromosApp \u2014 Promociones cerca tuyo" }, { "default": async ($$result2) => renderTemplate` ${renderComponent($$result2, "Header", $$Header, { "city": cityHint })} ${renderComponent($$result2, "FilterBar", $$FilterBar, {})} ${maybeRenderHead()}<main class="flex-1"> ${renderComponent($$result2, "CategoryPills", $$CategoryPills, { "categories": categories })} ${renderComponent($$result2, "FavoritesSection", FavoritesSection, { "client:load": true, "client:component-hydration": "load", "client:component-path": "D:/PromosApp/PromosApp/src/components/FavoritesSection.tsx", "client:component-export": "default" })} ${renderComponent($$result2, "HomeSections", HomeSections, { "client:load": true, "client:component-hydration": "load", "client:component-path": "D:/PromosApp/PromosApp/src/components/HomeSections.tsx", "client:component-export": "default" })} </main> ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/index.astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/index.astro";
const $$url = "";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
