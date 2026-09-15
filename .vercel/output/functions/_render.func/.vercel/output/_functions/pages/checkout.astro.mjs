import { c as createComponent, a as renderComponent, r as renderTemplate, b as createAstro, m as maybeRenderHead } from '../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../chunks/Layout_DcKm7pZ2.mjs';
import { $ as $$Header } from '../chunks/Header_DH2ZI1zK.mjs';
import { jsxs, jsx, Fragment } from 'react/jsx-runtime';
import { useState, useMemo, useEffect } from 'react';
import { D as DURATION_LABELS, b as DURATION_DAYS, c as DURATION_PRICE, p as priceCart, U as UPSELL_DAILY_PRICE, G as GOLD_DAILY_PRICE } from '../chunks/pricing_C3lHRbFD.mjs';
export { renderers } from '../renderers.mjs';

const DAYS_ES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre"
];
function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function fromISO(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}
const DURATIONS = ["1d", "3d", "7d"];
const fmt$1 = (n) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
function DateCalendar({ blocks, onBlocksChange, selectedDuration, onDurationChange, isPro }) {
  const today = /* @__PURE__ */ new Date();
  today.setHours(0, 0, 0, 0);
  const todayISO = toISO(today);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [hoveredDates, setHoveredDates] = useState([]);
  const allSelectedDates = useMemo(() => new Set(blocks.flatMap((b) => b.dates)), [blocks]);
  const calendarDays = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startDay = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const days = [];
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startDay - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth - 1, prevMonthDays - i);
      days.push({ date: toISO(d), day: prevMonthDays - i, isCurrentMonth: false, isPast: d < today });
    }
    for (let i = 1; i <= daysInMonth; i++) {
      const d = new Date(viewYear, viewMonth, i);
      days.push({ date: toISO(d), day: i, isCurrentMonth: true, isPast: d < today });
    }
    const remaining = 42 - days.length;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(viewYear, viewMonth + 1, i);
      days.push({ date: toISO(d), day: i, isCurrentMonth: false, isPast: d < today });
    }
    return days;
  }, [viewYear, viewMonth, today]);
  function handleDateClick(dateISO) {
    const date = fromISO(dateISO);
    if (date < today) return;
    const days = DURATION_DAYS[selectedDuration];
    const newDates = [];
    for (let i = 0; i < days; i++) {
      newDates.push(toISO(addDays(date, i)));
    }
    const newBlock = { duration: selectedDuration, startDate: dateISO, dates: newDates };
    const existingDates = new Set(blocks.flatMap((b) => b.dates));
    const hasOverlap = newDates.some((d) => existingDates.has(d));
    if (hasOverlap) return;
    onBlocksChange([...blocks, newBlock]);
  }
  function handleRemoveBlock(index) {
    onBlocksChange(blocks.filter((_, i) => i !== index));
  }
  function handleMouseEnter(dateISO) {
    const date = fromISO(dateISO);
    if (date < today) {
      setHoveredDates([]);
      return;
    }
    const days = DURATION_DAYS[selectedDuration];
    const preview = [];
    for (let i = 0; i < days; i++) {
      preview.push(toISO(addDays(date, i)));
    }
    setHoveredDates(preview);
  }
  function handleMouseLeave() {
    setHoveredDates([]);
  }
  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(viewYear - 1);
    } else {
      setViewMonth(viewMonth - 1);
    }
  }
  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(viewYear + 1);
    } else {
      setViewMonth(viewMonth + 1);
    }
  }
  const totalDays = new Set(blocks.flatMap((b) => b.dates)).size;
  return /* @__PURE__ */ jsxs("div", { className: "border-t border-sand-300 pt-4", children: [
    /* @__PURE__ */ jsx("p", { className: "mb-2 text-sm font-medium", children: "Elegí los días de publicación" }),
    /* @__PURE__ */ jsx("div", { className: "mb-3 grid grid-cols-3 gap-2", children: DURATIONS.map((d) => /* @__PURE__ */ jsxs(
      "label",
      {
        className: `cursor-pointer rounded-card border p-2 text-center text-xs transition-colors ${selectedDuration === d ? "border-brand bg-brand-light/40" : "border-sand-300 hover:border-brand/50"}`,
        children: [
          /* @__PURE__ */ jsx(
            "input",
            {
              type: "radio",
              name: "calendar-duration",
              className: "sr-only",
              checked: selectedDuration === d,
              onChange: () => onDurationChange(d)
            }
          ),
          /* @__PURE__ */ jsx("span", { className: "block font-medium", children: d === "1d" ? "1 día" : d === "3d" ? "3 días" : "7 días" }),
          /* @__PURE__ */ jsx("span", { className: "block text-ink-soft", children: isPro ? "Gratis" : fmt$1(DURATION_PRICE[d]) })
        ]
      },
      d
    )) }),
    /* @__PURE__ */ jsxs("div", { className: "rounded-card border border-sand-300 bg-white p-3", children: [
      /* @__PURE__ */ jsxs("div", { className: "mb-2 flex items-center justify-between", children: [
        /* @__PURE__ */ jsx("button", { onClick: prevMonth, className: "rounded p-1 hover:bg-sand-200", "aria-label": "Mes anterior", children: /* @__PURE__ */ jsx("svg", { className: "h-4 w-4", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M15 19l-7-7 7-7" }) }) }),
        /* @__PURE__ */ jsxs("span", { className: "text-sm font-medium", children: [
          MONTHS_ES[viewMonth],
          " ",
          viewYear
        ] }),
        /* @__PURE__ */ jsx("button", { onClick: nextMonth, className: "rounded p-1 hover:bg-sand-200", "aria-label": "Mes siguiente", children: /* @__PURE__ */ jsx("svg", { className: "h-4 w-4", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M9 5l7 7-7 7" }) }) })
      ] }),
      /* @__PURE__ */ jsx("div", { className: "grid grid-cols-7 gap-1 text-center text-xs text-ink-soft", children: DAYS_ES.map((d) => /* @__PURE__ */ jsx("div", { className: "py-1 font-medium", children: d }, d)) }),
      /* @__PURE__ */ jsx("div", { className: "grid grid-cols-7 gap-1", children: calendarDays.map(({ date, day, isCurrentMonth, isPast }) => {
        const isSelected = allSelectedDates.has(date);
        const isHovered = hoveredDates.includes(date) && !isSelected;
        const isToday = date === todayISO;
        return /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            disabled: isPast || !isCurrentMonth,
            onClick: () => handleDateClick(date),
            onMouseEnter: () => handleMouseEnter(date),
            onMouseLeave: handleMouseLeave,
            className: `relative h-8 w-full rounded text-xs transition-colors ${!isCurrentMonth ? "text-sand-300" : isPast ? "cursor-not-allowed text-sand-300" : isSelected ? "bg-brand text-white font-bold" : isHovered ? "bg-brand-light/60 text-brand-dark" : isToday ? "ring-1 ring-brand text-brand" : "hover:bg-sand-200"}`,
            children: day
          },
          date
        );
      }) })
    ] }),
    blocks.length > 0 && /* @__PURE__ */ jsxs("div", { className: "mt-3 space-y-1.5", children: [
      /* @__PURE__ */ jsxs("p", { className: "text-xs font-medium text-ink-soft", children: [
        "Días seleccionados (",
        totalDays,
        "):"
      ] }),
      blocks.map((block, i) => /* @__PURE__ */ jsxs("div", { className: "flex items-center justify-between rounded bg-sand-100 px-3 py-1.5 text-xs", children: [
        /* @__PURE__ */ jsxs("span", { children: [
          DURATION_LABELS[block.duration],
          " — ",
          block.dates.map((d) => {
            const dt = fromISO(d);
            return `${dt.getDate()}/${dt.getMonth() + 1}`;
          }).join(", ")
        ] }),
        /* @__PURE__ */ jsx("button", { onClick: () => handleRemoveBlock(i), className: "text-ink-soft hover:text-brand-dark", "aria-label": "Quitar bloque", children: /* @__PURE__ */ jsx("svg", { className: "h-3.5 w-3.5", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })
      ] }, i))
    ] })
  ] });
}

const fmt = (n) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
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
            blocks: [],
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
      [id]: { promo_id: id, duration: "1d", blocks: [], highlight_home: false, highlight_instagram: false, is_gold: false }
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
  function updateBlocks(id, blocks) {
    setCart((prev) => ({ ...prev, [id]: { ...prev[id], blocks } }));
  }
  function updateDuration(id, duration) {
    setCart((prev) => ({ ...prev, [id]: { ...prev[id], duration } }));
  }
  const hasItems = cartItems.length > 0;
  const allHaveDates = cartItems.every((item) => item.blocks.length > 0);
  async function handleFinalize() {
    if (!allHaveDates) {
      setErrorMsg("Seleccioná al menos un día de publicación para cada promo.");
      return;
    }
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
          /* @__PURE__ */ jsx(
            DateCalendar,
            {
              blocks: item.blocks,
              onBlocksChange: (blocks) => updateBlocks(id, blocks),
              selectedDuration: item.duration,
              onDurationChange: (d) => updateDuration(id, d),
              isPro: seller?.is_pro ?? false
            }
          ),
          /* @__PURE__ */ jsxs("div", { className: "border-t border-sand-300 pt-4 mt-4", children: [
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
      hasItems && /* @__PURE__ */ jsxs("div", { className: "card p-5", children: [
        /* @__PURE__ */ jsx("h3", { className: "mb-3 font-display text-lg font-bold", children: "Resumen de la orden" }),
        /* @__PURE__ */ jsxs("div", { className: "flex flex-col gap-2", children: [
          pricing.items.map((item) => {
            const draft = drafts.find((d) => d.id === item.promo_id);
            item.total_days;
            const blocksLabel = item.blocks.map((b) => {
              const dates = b.dates.map((d) => {
                const dt = /* @__PURE__ */ new Date(d + "T12:00:00");
                return `${dt.getDate()}/${dt.getMonth() + 1}`;
              }).join(", ");
              return `${b.duration === "1d" ? "1d" : b.duration === "3d" ? "3d" : "7d"} (${dates})`;
            }).join(" + ");
            return /* @__PURE__ */ jsxs("div", { className: "flex justify-between text-sm", children: [
              /* @__PURE__ */ jsxs("span", { className: "text-ink-soft", children: [
                draft?.nombre ?? "Publicación",
                " — ",
                blocksLabel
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
                  " — upsells (",
                  item.total_days,
                  " días)"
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
        /* @__PURE__ */ jsx("button", { onClick: handleFinalize, disabled: submitting || !allHaveDates, className: "btn-primary mt-5 w-full", children: submitting ? "Procesando…" : pricing.total === 0 ? "Publicar gratis" : "Proceder al pago" })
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
