import { jsxs, jsx } from 'react/jsx-runtime';

const fmt = (n) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
function PromoCardReact({ promo }) {
  const hasDiscount = promo.original_price != null && promo.promo_price != null && promo.original_price > promo.promo_price;
  const discountPct = hasDiscount ? Math.round(100 - promo.promo_price / promo.original_price * 100) : null;
  return /* @__PURE__ */ jsxs(
    "button",
    {
      type: "button",
      onClick: () => window.dispatchEvent(new CustomEvent("promosapp:open-promo", { detail: promo })),
      className: "w-full text-left rounded-card bg-white shadow-card transition-transform hover:-translate-y-0.5",
      children: [
        /* @__PURE__ */ jsxs("div", { className: "relative aspect-[4/3] w-full overflow-hidden rounded-t-card bg-sand-200", children: [
          promo.image_url ? /* @__PURE__ */ jsx("img", { src: promo.image_url, alt: promo.title, className: "h-full w-full object-cover", loading: "lazy" }) : /* @__PURE__ */ jsx("div", { className: "grid h-full place-items-center text-ink-soft/50", children: "Sin imagen" }),
          promo.is_gold && /* @__PURE__ */ jsx("span", { className: "absolute left-2 top-2 rounded-full bg-mustard px-2 py-0.5 text-xs font-semibold text-ink", children: "GOLD" }),
          discountPct && /* @__PURE__ */ jsxs("span", { className: "absolute right-2 top-2 rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-white", children: [
            "-",
            discountPct,
            "%"
          ] })
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "p-3", children: [
          /* @__PURE__ */ jsx("p", { className: "line-clamp-1 text-sm text-ink-soft", children: promo.seller.business_name }),
          /* @__PURE__ */ jsx("h3", { className: "line-clamp-2 font-display text-base font-semibold leading-snug", children: promo.title }),
          /* @__PURE__ */ jsxs("div", { className: "mt-1.5 flex items-baseline gap-2", children: [
            promo.promo_price != null && /* @__PURE__ */ jsx("span", { className: "font-display text-lg font-bold text-brand", children: fmt(promo.promo_price) }),
            hasDiscount && /* @__PURE__ */ jsx("span", { className: "text-sm text-ink-soft/70 line-through", children: fmt(promo.original_price) })
          ] })
        ] })
      ]
    }
  );
}

export { PromoCardReact as P };
