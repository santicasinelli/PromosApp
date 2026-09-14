import { c as createComponent, a as renderComponent, r as renderTemplate, b as createAstro, m as maybeRenderHead } from '../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../chunks/Layout_R2K1juYd.mjs';
import { $ as $$Header } from '../chunks/Header_Te8iKkjd.mjs';
import { jsx, jsxs, Fragment } from 'react/jsx-runtime';
import { useState, useEffect, useMemo } from 'react';
import { p as priceCart, b as DURATION_LABELS, c as DURATION_PRICE, U as UPSELL_DAILY_PRICE, G as GOLD_DAILY_PRICE } from '../chunks/pricing_BG43dUPJ.mjs';
export { renderers } from '../renderers.mjs';

const fmt = (n) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
const DURATIONS = ["1d", "3d", "7d"];
function CheckoutCart({ initialPromoId }) {
  const [seller, setSeller] = useState(null);
  const [drafts, setDrafts] = useState([]);
  const [cart, setCart] = useState({});
  const [addingId, setAddingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  useEffect(() => {
    fetch("/api/seller/promos").then((r) => r.json()).then((data) => {
      setSeller(data.seller ?? null);
      const draftPromos = (data.promos ?? []).filter((p) => p.estado === "DRAFT");
      setDrafts(draftPromos);
      if (initialPromoId && draftPromos.some((p) => p.id === initialPromoId)) {
        setCart({
          [initialPromoId]: {
            promo_id: initialPromoId,
            duration: "1d",
            highlight_home: false,
            highlight_instagram: false,
            is_gold: false
          }
        });
      }
    }).finally(() => setLoading(false));
  }, [initialPromoId]);
  const cartItems = Object.values(cart);
  const pricing = useMemo(
    () => priceCart(cartItems, seller?.is_pro ?? false),
    [cartItems, seller?.is_pro]
  );
  const availableToAdd = drafts.filter((d) => !(d.id in cart));
  function addToCart(id) {
    if (!id) return;
    setCart((prev) => ({
      ...prev,
      [id]: { promo_id: id, duration: "1d", highlight_home: false, highlight_instagram: false, is_gold: false }
    }));
    setAddingId("");
  }
  function removeFromCart(id) {
    setCart((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }
  function updateItem(id, patch) {
    setCart((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }
  async function handleFinalize() {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const endpoint = pricing.total === 0 ? "/api/checkout/activate-free" : "/api/checkout/create-preference";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "promos", items: cartItems })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo procesar el pedido");
      if (data.init_point) {
        window.location.href = data.init_point;
      } else {
        window.location.href = "/seller/dashboard";
      }
    } catch (err) {
      setErrorMsg(err.message);
      setSubmitting(false);
    }
  }
  if (loading) {
    return /* @__PURE__ */ jsx("div", { className: "mx-auto max-w-3xl px-4 py-10 text-ink-soft", children: "Cargando…" });
  }
  return /* @__PURE__ */ jsxs("div", { className: "mx-auto max-w-3xl px-4 py-8", children: [
    /* @__PURE__ */ jsx("h1", { className: "mb-1 font-display text-2xl font-bold", children: "Finalizar publicación" }),
    /* @__PURE__ */ jsx("p", { className: "mb-6 text-sm text-ink-soft", children: "Revisá los detalles de tu promoción y elegí las opciones de publicación." }),
    seller?.is_pro && /* @__PURE__ */ jsx("p", { className: "mb-4 rounded-card bg-moss-light px-4 py-2.5 text-sm text-moss", children: "Tenés Plan Pro activo: publicar no tiene costo (salvo que elijas upsells)." }),
    cartItems.length === 0 && /* @__PURE__ */ jsx("p", { className: "text-sm text-ink-soft", children: "Agregá al menos una publicación para continuar." }),
    /* @__PURE__ */ jsxs("div", { className: "flex flex-col gap-4", children: [
      Object.keys(cart).map((id) => {
        const draft = drafts.find((d) => d.id === id);
        const item = cart[id];
        return /* @__PURE__ */ jsxs("div", { className: "card p-5", children: [
          /* @__PURE__ */ jsxs("div", { className: "mb-4 flex items-start gap-4", children: [
            /* @__PURE__ */ jsx("div", { className: "h-24 w-24 shrink-0 overflow-hidden rounded-card bg-sand-200", children: draft?.image_url && /* @__PURE__ */ jsx("img", { src: draft.image_url, alt: "", className: "h-full w-full object-cover" }) }),
            /* @__PURE__ */ jsxs("div", { className: "flex-1", children: [
              /* @__PURE__ */ jsxs("div", { className: "flex items-start justify-between gap-2", children: [
                /* @__PURE__ */ jsx("h2", { className: "font-display text-lg font-bold", children: draft?.nombre ?? "Publicación" }),
                /* @__PURE__ */ jsx(
                  "button",
                  {
                    onClick: () => removeFromCart(id),
                    className: "text-sm text-ink-soft hover:text-brand-dark",
                    children: "Quitar"
                  }
                )
              ] }),
              draft?.descripcion && /* @__PURE__ */ jsx("p", { className: "mt-1 text-sm text-ink-soft line-clamp-2", children: draft.descripcion }),
              draft?.precio != null && /* @__PURE__ */ jsx("p", { className: "mt-2 font-display text-xl font-bold text-brand", children: fmt(draft.precio) })
            ] })
          ] }),
          /* @__PURE__ */ jsxs("div", { className: "mb-4 border-t border-sand-300 pt-4", children: [
            /* @__PURE__ */ jsx("p", { className: "mb-2 text-sm font-medium", children: "Duración de la publicación" }),
            /* @__PURE__ */ jsx("div", { className: "grid grid-cols-3 gap-2", children: DURATIONS.map((d) => /* @__PURE__ */ jsxs(
              "label",
              {
                className: `cursor-pointer rounded-card border p-3 text-center text-sm transition-colors ${item.duration === d ? "border-brand bg-brand-light/40" : "border-sand-300 hover:border-brand/50"}`,
                children: [
                  /* @__PURE__ */ jsx(
                    "input",
                    {
                      type: "radio",
                      name: `duration-${id}`,
                      className: "sr-only",
                      checked: item.duration === d,
                      onChange: () => updateItem(id, { duration: d })
                    }
                  ),
                  /* @__PURE__ */ jsx("span", { className: "block font-medium", children: DURATION_LABELS[d] }),
                  /* @__PURE__ */ jsx("span", { className: "block text-ink-soft", children: seller?.is_pro ? "Gratis" : fmt(DURATION_PRICE[d]) })
                ]
              },
              d
            )) })
          ] }),
          /* @__PURE__ */ jsxs("div", { className: "border-t border-sand-300 pt-4", children: [
            /* @__PURE__ */ jsx("p", { className: "mb-2 text-sm font-medium", children: "Opciones adicionales" }),
            /* @__PURE__ */ jsxs("div", { className: "flex flex-col gap-2 text-sm", children: [
              /* @__PURE__ */ jsxs("label", { className: "flex items-center gap-2", children: [
                /* @__PURE__ */ jsx(
                  "input",
                  {
                    type: "checkbox",
                    checked: item.highlight_home,
                    disabled: item.is_gold,
                    onChange: (e) => updateItem(id, { highlight_home: e.target.checked }),
                    className: "rounded border-sand-300 text-brand focus:ring-brand"
                  }
                ),
                /* @__PURE__ */ jsxs("span", { children: [
                  "Destacar en Inicio ",
                  /* @__PURE__ */ jsxs("span", { className: "text-ink-soft", children: [
                    "(+",
                    fmt(UPSELL_DAILY_PRICE),
                    "/día)"
                  ] })
                ] })
              ] }),
              /* @__PURE__ */ jsxs("label", { className: "flex items-center gap-2", children: [
                /* @__PURE__ */ jsx(
                  "input",
                  {
                    type: "checkbox",
                    checked: item.highlight_instagram,
                    disabled: item.is_gold,
                    onChange: (e) => updateItem(id, { highlight_instagram: e.target.checked }),
                    className: "rounded border-sand-300 text-brand focus:ring-brand"
                  }
                ),
                /* @__PURE__ */ jsxs("span", { children: [
                  "Publicar en Instagram ",
                  /* @__PURE__ */ jsxs("span", { className: "text-ink-soft", children: [
                    "(+",
                    fmt(UPSELL_DAILY_PRICE),
                    "/día)"
                  ] })
                ] })
              ] }),
              /* @__PURE__ */ jsxs("label", { className: "flex items-center gap-2 font-medium text-mustard-dark", children: [
                /* @__PURE__ */ jsx(
                  "input",
                  {
                    type: "checkbox",
                    checked: item.is_gold,
                    onChange: (e) => updateItem(id, {
                      is_gold: e.target.checked,
                      highlight_home: e.target.checked ? false : item.highlight_home,
                      highlight_instagram: e.target.checked ? false : item.highlight_instagram
                    }),
                    className: "rounded border-sand-300 text-brand focus:ring-brand"
                  }
                ),
                /* @__PURE__ */ jsxs("span", { children: [
                  "Promo GOLD — Destacar + Instagram ",
                  /* @__PURE__ */ jsxs("span", { className: "text-ink-soft", children: [
                    "(+",
                    fmt(GOLD_DAILY_PRICE),
                    "/día)"
                  ] })
                ] })
              ] })
            ] })
          ] })
        ] }, id);
      }),
      availableToAdd.length > 0 && /* @__PURE__ */ jsxs("div", { className: "flex items-center gap-2", children: [
        /* @__PURE__ */ jsxs(
          "select",
          {
            value: addingId,
            onChange: (e) => setAddingId(e.target.value),
            className: "input-field flex-1",
            children: [
              /* @__PURE__ */ jsx("option", { value: "", children: "+ Agregar otra publicación al carrito…" }),
              availableToAdd.map((d) => /* @__PURE__ */ jsx("option", { value: d.id, children: d.nombre }, d.id))
            ]
          }
        ),
        /* @__PURE__ */ jsx("button", { onClick: () => addToCart(addingId), className: "btn-secondary shrink-0", children: "Agregar" })
      ] }),
      cartItems.length > 0 && /* @__PURE__ */ jsxs("div", { className: "card p-5", children: [
        /* @__PURE__ */ jsx("h3", { className: "mb-3 font-display text-lg font-bold", children: "Resumen de la orden" }),
        /* @__PURE__ */ jsxs("div", { className: "flex flex-col gap-2", children: [
          pricing.items.map((item) => {
            const draft = drafts.find((d) => d.id === item.promo_id);
            return /* @__PURE__ */ jsxs("div", { className: "flex justify-between text-sm", children: [
              /* @__PURE__ */ jsxs("span", { className: "text-ink-soft", children: [
                draft?.nombre ?? "Publicación",
                " — ",
                DURATION_LABELS[item.duration]
              ] }),
              /* @__PURE__ */ jsx("span", { children: item.base_price === 0 ? "Gratis" : fmt(item.base_price) })
            ] }, item.promo_id);
          }),
          pricing.items.some((i) => i.upsell_price > 0) && /* @__PURE__ */ jsxs(Fragment, { children: [
            /* @__PURE__ */ jsx("div", { className: "my-2 border-t border-sand-200" }),
            pricing.items.filter((i) => i.upsell_price > 0).map((item) => {
              const draft = drafts.find((d) => d.id === item.promo_id);
              return /* @__PURE__ */ jsxs("div", { className: "flex justify-between text-sm", children: [
                /* @__PURE__ */ jsxs("span", { className: "text-ink-soft", children: [
                  draft?.nombre,
                  " — upsells"
                ] }),
                /* @__PURE__ */ jsx("span", { children: fmt(item.upsell_price) })
              ] }, `upsell-${item.promo_id}`);
            })
          ] }),
          pricing.discount > 0 && /* @__PURE__ */ jsxs("div", { className: "flex justify-between text-sm text-moss", children: [
            /* @__PURE__ */ jsx("span", { children: "Descuento por combinar publicaciones" }),
            /* @__PURE__ */ jsxs("span", { children: [
              "-",
              fmt(pricing.discount)
            ] })
          ] }),
          /* @__PURE__ */ jsx("div", { className: "my-2 border-t border-sand-300" }),
          /* @__PURE__ */ jsxs("div", { className: "flex justify-between font-display text-xl font-bold", children: [
            /* @__PURE__ */ jsx("span", { children: "Total" }),
            /* @__PURE__ */ jsx("span", { children: pricing.total === 0 ? "Gratis" : fmt(pricing.total) })
          ] })
        ] }),
        errorMsg && /* @__PURE__ */ jsx("p", { className: "mt-3 text-sm text-brand-dark", children: errorMsg }),
        /* @__PURE__ */ jsx("button", { onClick: handleFinalize, disabled: submitting, className: "btn-primary mt-5 w-full", children: submitting ? "Procesando…" : pricing.total === 0 ? "Publicar gratis" : "Proceder al pago" })
      ] })
    ] })
  ] });
}

const $$Astro = createAstro();
const $$Checkout = createComponent(($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Checkout;
  const promoId = Astro2.url.searchParams.get("promo") ?? void 0;
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": "Checkout \u2014 PromosApp" }, { "default": ($$result2) => renderTemplate` ${renderComponent($$result2, "Header", $$Header, {})} ${maybeRenderHead()}<main class="flex-1"> ${renderComponent($$result2, "CheckoutCart", CheckoutCart, { "client:load": true, "initialPromoId": promoId, "client:component-hydration": "load", "client:component-path": "D:/PromosApp/PromosApp/src/components/CheckoutCart.tsx", "client:component-export": "default" })} </main> ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/checkout.astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/checkout.astro";
const $$url = "/checkout";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Checkout,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
