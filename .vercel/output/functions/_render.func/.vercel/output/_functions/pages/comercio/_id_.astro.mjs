import { c as createComponent, m as maybeRenderHead, d as addAttribute, r as renderTemplate, b as createAstro, a as renderComponent } from '../../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../../chunks/Layout_DcKm7pZ2.mjs';
import { $ as $$Header } from '../../chunks/Header_DH2ZI1zK.mjs';
import 'clsx';
import { p as publicCacheHeaders } from '../../chunks/cache_Dgh2hvvp.mjs';
import { m as mapEmbeddedPromo } from '../../chunks/promos_BzZZS8yc.mjs';
export { renderers } from '../../renderers.mjs';

const $$Astro$1 = createAstro();
const $$PromoCard = createComponent(($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro$1, $$props, $$slots);
  Astro2.self = $$PromoCard;
  const { promo } = Astro2.props;
  const hasDiscount = promo.original_price != null && promo.promo_price != null && promo.original_price > promo.promo_price;
  const discountPct = hasDiscount ? Math.round(100 - promo.promo_price / promo.original_price * 100) : null;
  const fmt = (n) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
  return renderTemplate`${maybeRenderHead()}<button type="button" class="promo-card group w-full text-left rounded-card bg-white shadow-card transition-transform hover:-translate-y-0.5"${addAttribute(JSON.stringify(promo), "data-promo")}> <div class="relative aspect-[4/3] w-full overflow-hidden rounded-t-card bg-sand-200"> ${promo.image_url ? renderTemplate`<img${addAttribute(promo.image_url, "src")}${addAttribute(promo.title, "alt")} class="h-full w-full object-cover" loading="lazy">` : renderTemplate`<div class="grid h-full place-items-center text-ink-soft/50">Sin imagen</div>`} ${promo.is_gold && renderTemplate`<span class="absolute left-2 top-2 rounded-full bg-mustard px-2 py-0.5 text-xs font-semibold text-ink">
GOLD
</span>`} ${discountPct && renderTemplate`<span class="absolute right-2 top-2 rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-white">
-${discountPct}%
</span>`} </div> <div class="p-3"> <p class="line-clamp-1 text-sm text-ink-soft">${promo.seller.business_name}</p> <h3 class="line-clamp-2 font-display text-base font-600 leading-snug">${promo.title}</h3> <div class="mt-1.5 flex items-baseline gap-2"> ${promo.promo_price != null && renderTemplate`<span class="font-display text-lg font-700 text-brand">${fmt(promo.promo_price)}</span>`} ${hasDiscount && renderTemplate`<span class="text-sm text-ink-soft/70 line-through">${fmt(promo.original_price)}</span>`} </div> </div> </button>`;
}, "D:/PromosApp/PromosApp/src/components/PromoCard.astro", void 0);

const $$Astro = createAstro();
const $$id = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$id;
  const { id } = Astro2.params;
  const { supabase } = Astro2.locals;
  const { data: comercio } = await supabase.from("comercio").select(
    "id, nombre, descripcion, logo_path, direccion:direccion ( calle, nro, ciudad:ciudad ( nombre ) )"
  ).eq("id", id).maybeSingle();
  if (!comercio) {
    return new Response(null, { status: 404 });
  }
  const direccion = comercio.direccion;
  const addressLine = direccion ? `${direccion.calle} ${direccion.nro ?? ""}`.trim() : null;
  const cityName = direccion?.ciudad?.nombre ?? null;
  const { data: promoRows } = await supabase.from("promo").select(
    `
    id, nombre, precio,
    comercio:comercio ( id, nombre, direccion:direccion ( ciudad:ciudad ( nombre ) ) ),
    promo_imagen ( path, orden ),
    promo_publicacion!inner ( destacar, publicar_instagram, estado )
    `
  ).eq("id_comercio", comercio.id).eq("estado", "ACTIVE").eq("promo_publicacion.estado", "ACTIVE").order("created_at", { ascending: false });
  const promos = (promoRows ?? []).map((row) => mapEmbeddedPromo(row));
  Astro2.response.headers.set("Cache-Control", publicCacheHeaders()["Cache-Control"]);
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": `${comercio.nombre} \u2014 PromosApp` }, { "default": async ($$result2) => renderTemplate` ${renderComponent($$result2, "Header", $$Header, {})} ${maybeRenderHead()}<main class="flex-1"> <div class="relative h-40 w-full bg-sand-300 sm:h-56"></div> <div class="mx-auto -mt-10 max-w-6xl px-4"> <div class="flex items-end gap-4"> <div class="h-20 w-20 shrink-0 overflow-hidden rounded-card border-4 border-sand bg-white shadow-card"> ${comercio.logo_path ? renderTemplate`<img${addAttribute(comercio.logo_path, "src")}${addAttribute(comercio.nombre, "alt")} class="h-full w-full object-cover">` : renderTemplate`<div class="grid h-full w-full place-items-center font-display text-2xl text-ink-soft"> ${comercio.nombre.charAt(0)} </div>`} </div> <div class="pb-1"> <h1 class="font-display text-2xl font-bold">${comercio.nombre}</h1> ${addressLine && renderTemplate`<p class="text-sm text-ink-soft"> ${addressLine}${cityName ? `, ${cityName}` : ""} </p>`} </div> </div> <section class="py-6"> <h2 class="mb-3 text-lg font-semibold">Promos activas</h2> ${promos.length > 0 ? renderTemplate`<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"> ${promos.map((p) => renderTemplate`${renderComponent($$result2, "PromoCard", $$PromoCard, { "promo": p })}`)} </div>` : renderTemplate`<p class="text-sm text-ink-soft">Este comercio no tiene promociones activas en este momento.</p>`} </section> </div> </main> ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/comercio/[id].astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/comercio/[id].astro";
const $$url = "/comercio/[id]";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$id,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
