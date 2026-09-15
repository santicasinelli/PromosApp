import { c as createComponent, m as maybeRenderHead, r as renderTemplate, d as addAttribute, e as renderHead, f as renderSlot, a as renderComponent, b as createAstro } from './astro/server_ntwdVc01.mjs';
import 'kleur/colors';
/* empty css                          */
import 'clsx';
import { jsx, jsxs } from 'react/jsx-runtime';
import { useState, useRef, useEffect } from 'react';

const $$Footer = createComponent(($$result, $$props, $$slots) => {
  return renderTemplate`${maybeRenderHead()}<footer class="mt-auto border-t border-sand-300 bg-white"> <div class="mx-auto flex max-w-6xl flex-col items-center gap-2 px-6 py-8 text-sm text-ink-soft sm:flex-row sm:justify-between"> <p>Creado por Reinnovar</p> <div class="flex items-center gap-4"> <a href="https://instagram.com/promosapp.ar" target="_blank" rel="noopener noreferrer" class="hover:text-brand">
@promosapp.ar
</a> <a href="mailto:promosappcontact@gmail.com" class="hover:text-brand">
promosappcontact@gmail.com
</a> </div> </div> </footer>`;
}, "D:/PromosApp/PromosApp/src/components/Footer.astro", void 0);

function CityGate({ initialCity }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("idle");
  const [errorMsg, setErrorMsg] = useState(null);
  const [cityQuery, setCityQuery] = useState("");
  const [cityOptions, setCityOptions] = useState([]);
  const [selectedCity, setSelectedCity] = useState(null);
  const cityDebounceRef = useRef(null);
  useEffect(() => {
    const cached = initialCity ?? localStorage.getItem("promosapp_city");
    if (!cached) setOpen(true);
    const openHandler = () => setOpen(true);
    window.addEventListener("promosapp:open-city-modal", openHandler);
    return () => window.removeEventListener("promosapp:open-city-modal", openHandler);
  }, [initialCity]);
  useEffect(() => {
    setSelectedCity((prev) => prev && prev.nombre === cityQuery ? prev : null);
    if (cityDebounceRef.current) clearTimeout(cityDebounceRef.current);
    if (cityQuery.trim().length < 2) {
      setCityOptions([]);
      return;
    }
    cityDebounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/ciudades?q=${encodeURIComponent(cityQuery.trim())}`);
        const data = await res.json();
        setCityOptions(Array.isArray(data) ? data : []);
      } catch {
        setCityOptions([]);
      }
    }, 250);
  }, [cityQuery]);
  function pickCity(option) {
    setSelectedCity(option);
    setCityQuery(option.nombre);
    setCityOptions([]);
  }
  function persistCity(city, coords) {
    localStorage.setItem("promosapp_city", city);
    document.cookie = `promosapp_city=${encodeURIComponent(city)}; path=/; max-age=${60 * 60 * 24 * 180}`;
    if (coords) {
      localStorage.setItem("promosapp_coords", JSON.stringify(coords));
    }
    window.dispatchEvent(new CustomEvent("promosapp:city-changed", { detail: { city } }));
    setOpen(false);
    setStatus("idle");
    setCityQuery("");
    setSelectedCity(null);
    setCityOptions([]);
    window.location.reload();
  }
  function detectLocation() {
    setStatus("resolving");
    setErrorMsg(null);
    if (!("geolocation" in navigator)) {
      setStatus("manual");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(
            `/api/geocode?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`
          );
          const data = await res.json();
          if (data.city) {
            persistCity(data.city, { lat: pos.coords.latitude, lon: pos.coords.longitude });
          } else {
            setErrorMsg("No pudimos identificar tu ciudad automáticamente.");
            setStatus("manual");
          }
        } catch {
          setErrorMsg("Hubo un problema resolviendo tu ubicación.");
          setStatus("manual");
        }
      },
      () => {
        setStatus("manual");
      },
      { enableHighAccuracy: false, timeout: 8e3 }
    );
  }
  function submitManual(e) {
    e.preventDefault();
    if (!selectedCity) return;
    persistCity(selectedCity.nombre);
  }
  if (!open) return null;
  return /* @__PURE__ */ jsx(
    "div",
    {
      className: "fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4",
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": "city-gate-title",
      children: /* @__PURE__ */ jsxs("div", { className: "card w-full max-w-sm p-6", children: [
        /* @__PURE__ */ jsx("h2", { id: "city-gate-title", className: "text-xl font-semibold", children: "¿Dónde estás?" }),
        /* @__PURE__ */ jsx("p", { className: "mt-1 text-sm text-ink-soft", children: "Usamos tu ciudad para mostrarte promociones cerca tuyo." }),
        status !== "manual" ? /* @__PURE__ */ jsxs("div", { className: "mt-5 flex flex-col gap-2", children: [
          /* @__PURE__ */ jsx(
            "button",
            {
              onClick: detectLocation,
              disabled: status === "resolving",
              className: "btn-primary w-full",
              children: status === "resolving" ? "Buscando tu ubicación…" : "Usar mi ubicación actual"
            }
          ),
          /* @__PURE__ */ jsx("button", { onClick: () => setStatus("manual"), className: "btn-secondary w-full", children: "Escribir mi ciudad" })
        ] }) : /* @__PURE__ */ jsxs("form", { onSubmit: submitManual, className: "mt-5 flex flex-col gap-2", children: [
          errorMsg && /* @__PURE__ */ jsx("p", { className: "text-sm text-brand-dark", children: errorMsg }),
          /* @__PURE__ */ jsx("label", { htmlFor: "manual-city", className: "sr-only", children: "Tu ciudad" }),
          /* @__PURE__ */ jsxs("div", { className: "relative", children: [
            /* @__PURE__ */ jsx(
              "input",
              {
                id: "manual-city",
                autoFocus: true,
                value: cityQuery,
                onChange: (e) => setCityQuery(e.target.value),
                placeholder: "Ej: Tandil",
                className: "input-field",
                autoComplete: "off"
              }
            ),
            cityOptions.length > 0 && !selectedCity && /* @__PURE__ */ jsx("ul", { className: "absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-card border border-ink-soft/20 bg-white text-sm shadow-lg", children: cityOptions.map((opt) => /* @__PURE__ */ jsx("li", { children: /* @__PURE__ */ jsxs(
              "button",
              {
                type: "button",
                onClick: () => pickCity(opt),
                className: "w-full px-3 py-2 text-left hover:bg-ink-soft/10",
                children: [
                  opt.nombre,
                  ", ",
                  opt.provincia
                ]
              }
            ) }, opt.id)) })
          ] }),
          /* @__PURE__ */ jsx("button", { type: "submit", className: "btn-primary w-full", disabled: !selectedCity, children: "Confirmar ciudad" })
        ] })
      ] })
    }
  );
}

const fmt = (n) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
function PromoDrawer() {
  const [promo, setPromo] = useState(null);
  useEffect(() => {
    const handler = (e) => setPromo(e.detail);
    window.addEventListener("promosapp:open-promo", handler);
    return () => window.removeEventListener("promosapp:open-promo", handler);
  }, []);
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") setPromo(null);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  if (!promo) return null;
  const hasDiscount = promo.original_price != null && promo.promo_price != null && promo.original_price > promo.promo_price;
  return /* @__PURE__ */ jsxs("div", { className: "fixed inset-0 z-40", role: "dialog", "aria-modal": "true", "aria-label": `Detalle de ${promo.title}`, children: [
    /* @__PURE__ */ jsx("div", { className: "absolute inset-0 bg-ink/40", onClick: () => setPromo(null) }),
    /* @__PURE__ */ jsxs("aside", { className: "absolute right-0 top-0 flex h-full w-full max-w-md flex-col overflow-y-auto bg-white shadow-xl", children: [
      /* @__PURE__ */ jsxs("div", { className: "relative aspect-[4/3] w-full bg-sand-200", children: [
        promo.image_url && /* @__PURE__ */ jsx("img", { src: promo.image_url, alt: promo.title, className: "h-full w-full object-cover" }),
        /* @__PURE__ */ jsx(
          "button",
          {
            onClick: () => setPromo(null),
            "aria-label": "Cerrar",
            className: "absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-ink shadow-card",
            children: "✕"
          }
        )
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "flex flex-1 flex-col gap-4 p-5", children: [
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx(
            "a",
            {
              href: `/comercio/${promo.seller.id}`,
              className: "text-sm font-medium text-brand hover:underline",
              children: promo.seller.business_name
            }
          ),
          /* @__PURE__ */ jsx("h2", { className: "mt-1 font-display text-2xl font-700 leading-snug", children: promo.title })
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "flex items-baseline gap-3", children: [
          promo.promo_price != null && /* @__PURE__ */ jsx("span", { className: "font-display text-3xl font-700 text-brand", children: fmt(promo.promo_price) }),
          hasDiscount && /* @__PURE__ */ jsx("span", { className: "text-lg text-ink-soft/70 line-through", children: fmt(promo.original_price) })
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "mt-auto flex flex-col gap-2 pt-4", children: [
          /* @__PURE__ */ jsx("a", { href: `/mapa?seller=${promo.seller.id}`, className: "btn-secondary w-full", children: "Ver en mapa" }),
          /* @__PURE__ */ jsx("a", { href: `/comercio/${promo.seller.id}`, className: "btn-primary w-full", children: "Ver perfil del comercio" })
        ] })
      ] })
    ] })
  ] });
}

const $$Astro = createAstro();
const $$Layout = createComponent(($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Layout;
  const {
    title = "PromosApp \u2014 Promociones cerca tuyo",
    description = "Encontr\xE1 las mejores promociones de comercios en tu ciudad, cerca tuyo.",
    hideFooter = false
  } = Astro2.props;
  const initialCity = Astro2.cookies.get("promosapp_city")?.value ?? null;
  return renderTemplate`<html lang="es"> <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="description"${addAttribute(description, "content")}><title>${title}</title><link rel="icon" href="/favicon.svg" type="image/svg+xml">${renderHead()}</head> <body class="min-h-screen flex flex-col"> ${renderSlot($$result, $$slots["default"])} ${!hideFooter && renderTemplate`${renderComponent($$result, "Footer", $$Footer, {})}`} ${renderComponent($$result, "CityGate", CityGate, { "client:load": true, "initialCity": initialCity, "client:component-hydration": "load", "client:component-path": "D:/PromosApp/PromosApp/src/components/CityGate.tsx", "client:component-export": "default" })} ${renderComponent($$result, "PromoDrawer", PromoDrawer, { "client:load": true, "client:component-hydration": "load", "client:component-path": "D:/PromosApp/PromosApp/src/components/PromoDrawer.tsx", "client:component-export": "default" })}  </body> </html>`;
}, "D:/PromosApp/PromosApp/src/layouts/Layout.astro", void 0);

export { $$Layout as $ };
