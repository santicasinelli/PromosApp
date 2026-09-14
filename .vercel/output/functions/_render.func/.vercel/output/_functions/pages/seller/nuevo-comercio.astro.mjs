import { c as createComponent, a as renderComponent, r as renderTemplate, b as createAstro, m as maybeRenderHead } from '../../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../../chunks/Layout_R2K1juYd.mjs';
import { $ as $$Header } from '../../chunks/Header_Te8iKkjd.mjs';
import { jsxs, jsx } from 'react/jsx-runtime';
import { useState, useRef, useEffect } from 'react';
import { g as getSupabaseBrowserClient } from '../../chunks/supabaseBrowser_C9DIWmla.mjs';
import { g as getOwnSeller } from '../../chunks/sellerAuth_CuvYuoBl.mjs';
export { renderers } from '../../renderers.mjs';

function SellerOnboardingForm() {
  const supabase = getSupabaseBrowserClient();
  const [needsProfile, setNeedsProfile] = useState(false);
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [calle, setCalle] = useState("");
  const [nro, setNro] = useState("");
  const [cityQuery, setCityQuery] = useState("");
  const [cityOptions, setCityOptions] = useState([]);
  const [selectedCity, setSelectedCity] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const cityDebounceRef = useRef(null);
  useEffect(() => {
    async function check() {
      const {
        data: { user }
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data: existing } = await supabase.from("usuario").select("id").eq("id", user.id).maybeSingle();
      if (!existing) {
        setNeedsProfile(true);
        const fullName = user.user_metadata?.full_name ?? "";
        const [first, ...rest] = fullName.trim().split(/\s+/).filter(Boolean);
        setNombre(first ?? "");
        setApellido(rest.join(" "));
      }
    }
    check();
  }, [supabase]);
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
  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedCity) {
      setErrorMsg("Elegí la ciudad de tu comercio de la lista.");
      return;
    }
    setLoading(true);
    try {
      const {
        data: { user }
      } = await supabase.auth.getUser();
      if (!user) throw new Error("No autenticado.");
      if (needsProfile) {
        if (!nombre.trim() || !apellido.trim()) {
          throw new Error("Completá tu nombre y apellido.");
        }
        const { error: usuarioError } = await supabase.from("usuario").insert({
          id: user.id,
          nombre: nombre.trim(),
          apellido: apellido.trim(),
          mail: user.email
        });
        if (usuarioError) throw usuarioError;
      }
      const geoRes = await fetch(
        `/api/geocode-forward?address=${encodeURIComponent(`${calle} ${nro}`.trim())}&city=${encodeURIComponent(selectedCity.nombre)}`
      );
      const geo = await geoRes.json();
      if (geo.lat == null || geo.lon == null) {
        throw new Error("No pudimos ubicar esa dirección. Revisá que esté bien escrita.");
      }
      const { error } = await supabase.rpc("registrar_comercio", {
        p_nombre: businessName.trim(),
        p_descripcion: null,
        p_id_ciudad: selectedCity.id,
        p_calle: calle.trim(),
        p_nro: nro.trim() || null,
        p_codigo_postal: null,
        p_lat: geo.lat,
        p_lon: geo.lon,
        p_online: false
      });
      if (error) throw error;
      window.location.href = "/seller/dashboard";
    } catch (err) {
      setErrorMsg(err.message ?? "Algo salió mal.");
      setLoading(false);
    }
  }
  return /* @__PURE__ */ jsxs("form", { onSubmit: handleSubmit, className: "mx-auto flex w-full max-w-md flex-col gap-3", children: [
    needsProfile && /* @__PURE__ */ jsxs("div", { className: "grid grid-cols-2 gap-3", children: [
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("label", { htmlFor: "nombre", className: "mb-1 block text-sm font-medium", children: "Nombre" }),
        /* @__PURE__ */ jsx(
          "input",
          {
            id: "nombre",
            value: nombre,
            onChange: (e) => setNombre(e.target.value),
            required: true,
            className: "input-field"
          }
        )
      ] }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("label", { htmlFor: "apellido", className: "mb-1 block text-sm font-medium", children: "Apellido" }),
        /* @__PURE__ */ jsx(
          "input",
          {
            id: "apellido",
            value: apellido,
            onChange: (e) => setApellido(e.target.value),
            required: true,
            className: "input-field"
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsx("label", { htmlFor: "businessName", className: "mb-1 block text-sm font-medium", children: "Nombre del comercio" }),
      /* @__PURE__ */ jsx(
        "input",
        {
          id: "businessName",
          value: businessName,
          onChange: (e) => setBusinessName(e.target.value),
          required: true,
          className: "input-field"
        }
      )
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "grid grid-cols-3 gap-3", children: [
      /* @__PURE__ */ jsxs("div", { className: "col-span-2", children: [
        /* @__PURE__ */ jsx("label", { htmlFor: "calle", className: "mb-1 block text-sm font-medium", children: "Calle" }),
        /* @__PURE__ */ jsx(
          "input",
          {
            id: "calle",
            value: calle,
            onChange: (e) => setCalle(e.target.value),
            placeholder: "Nombre de la calle",
            required: true,
            className: "input-field"
          }
        )
      ] }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("label", { htmlFor: "nro", className: "mb-1 block text-sm font-medium", children: "Número" }),
        /* @__PURE__ */ jsx("input", { id: "nro", value: nro, onChange: (e) => setNro(e.target.value), className: "input-field" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "relative", children: [
      /* @__PURE__ */ jsx("label", { htmlFor: "city", className: "mb-1 block text-sm font-medium", children: "Ciudad" }),
      /* @__PURE__ */ jsx(
        "input",
        {
          id: "city",
          value: cityQuery,
          onChange: (e) => setCityQuery(e.target.value),
          placeholder: "Empezá a escribir tu ciudad…",
          autoComplete: "off",
          required: true,
          className: "input-field"
        }
      ),
      cityOptions.length > 0 && /* @__PURE__ */ jsx("ul", { className: "absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-card border border-sand-300 bg-white shadow-card", children: cityOptions.map((c) => /* @__PURE__ */ jsx("li", { children: /* @__PURE__ */ jsxs(
        "button",
        {
          type: "button",
          onClick: () => pickCity(c),
          className: "block w-full px-3 py-2 text-left text-sm hover:bg-sand-100",
          children: [
            c.nombre,
            " ",
            /* @__PURE__ */ jsxs("span", { className: "text-ink-soft", children: [
              "— ",
              c.provincia
            ] })
          ]
        }
      ) }, c.id)) }),
      !selectedCity && cityQuery.trim().length >= 2 && /* @__PURE__ */ jsx("p", { className: "mt-1 text-xs text-ink-soft", children: "Elegí una ciudad de la lista." })
    ] }),
    errorMsg && /* @__PURE__ */ jsx("p", { className: "text-sm text-brand-dark", children: errorMsg }),
    /* @__PURE__ */ jsx("button", { type: "submit", disabled: loading, className: "btn-primary mt-2 w-full", children: loading ? "Creando comercio…" : "Registrar mi comercio" })
  ] });
}

const $$Astro = createAstro();
const $$NuevoComercio = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$NuevoComercio;
  const { user, supabase } = Astro2.locals;
  const existing = await getOwnSeller(supabase, user.id);
  if (existing) {
    return Astro2.redirect("/seller/dashboard");
  }
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": "Registrar mi comercio \u2014 PromosApp" }, { "default": async ($$result2) => renderTemplate` ${renderComponent($$result2, "Header", $$Header, {})} ${maybeRenderHead()}<main class="flex-1 px-4 py-10"> <h1 class="mb-6 text-center font-display text-2xl font-bold">Registrá tu comercio</h1> ${renderComponent($$result2, "SellerOnboardingForm", SellerOnboardingForm, { "client:load": true, "client:component-hydration": "load", "client:component-path": "D:/PromosApp/PromosApp/src/components/SellerOnboardingForm.tsx", "client:component-export": "default" })} </main> ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/seller/nuevo-comercio.astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/seller/nuevo-comercio.astro";
const $$url = "/seller/nuevo-comercio";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$NuevoComercio,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
