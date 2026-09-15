import { c as createComponent, a as renderComponent, r as renderTemplate, b as createAstro, m as maybeRenderHead } from '../../chunks/astro/server_ntwdVc01.mjs';
import 'kleur/colors';
import { $ as $$Layout } from '../../chunks/Layout_DcKm7pZ2.mjs';
import { $ as $$Header } from '../../chunks/Header_DH2ZI1zK.mjs';
import { jsxs, jsx } from 'react/jsx-runtime';
import { useState, useEffect } from 'react';
import { g as getSupabaseBrowserClient } from '../../chunks/supabaseBrowser_C9DIWmla.mjs';
import { g as getSupabaseServerClient } from '../../chunks/supabaseServer_hUN5pG2m.mjs';
export { renderers } from '../../renderers.mjs';

const DIAS_SEMANA = [
  { value: 1, label: "Lunes" },
  { value: 2, label: "Martes" },
  { value: 3, label: "Miércoles" },
  { value: 4, label: "Jueves" },
  { value: 5, label: "Viernes" },
  { value: 6, label: "Sábado" },
  { value: 7, label: "Domingo" }
];
function SellerOnboardingWizard({ comercioId }) {
  const supabase = getSupabaseBrowserClient();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [descripcion, setDescripcion] = useState("");
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);
  const [contactos, setContactos] = useState([
    { tipo: "WHATSAPP", valor: "" }
  ]);
  const [horarios, setHorarios] = useState([]);
  useEffect(() => {
    async function loadData() {
      const { data: comercio } = await supabase.from("comercio").select("descripcion, logo_path").eq("id", comercioId).single();
      if (comercio) {
        setDescripcion(comercio.descripcion || "");
        if (comercio.logo_path) setLogoPreview(comercio.logo_path);
      }
      const { data: contactosData } = await supabase.from("comercio_contacto").select("tipo, valor").eq("id_comercio", comercioId);
      if (contactosData && contactosData.length > 0) {
        setContactos(contactosData);
      }
      const { data: horariosData } = await supabase.from("comercio_horario").select("dia, apertura, cierre").eq("id_comercio", comercioId).order("dia");
      if (horariosData && horariosData.length > 0) {
        setHorarios(horariosData);
      }
    }
    loadData();
  }, [comercioId]);
  const handleLogoChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setLogoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setLogoPreview(reader.result);
      reader.readAsDataURL(file);
    }
  };
  const addContacto = () => {
    setContactos([...contactos, { tipo: "WHATSAPP", valor: "" }]);
  };
  const removeContacto = (index) => {
    setContactos(contactos.filter((_, i) => i !== index));
  };
  const updateContacto = (index, field, value) => {
    const updated = [...contactos];
    updated[index] = { ...updated[index], [field]: value };
    setContactos(updated);
  };
  const addHorario = () => {
    const nextDia = horarios.length > 0 ? Math.max(...horarios.map((h) => h.dia)) + 1 : 1;
    if (nextDia <= 7) {
      setHorarios([...horarios, { dia: nextDia, apertura: "09:00", cierre: "18:00" }]);
    }
  };
  const removeHorario = (index) => {
    setHorarios(horarios.filter((_, i) => i !== index));
  };
  const updateHorario = (index, field, value) => {
    const updated = [...horarios];
    updated[index] = { ...updated[index], [field]: value };
    setHorarios(updated);
  };
  const saveStep1 = async () => {
    setLoading(true);
    setError(null);
    try {
      let logoPath = null;
      if (logoFile) {
        const fileExt = logoFile.name.split(".").pop();
        const fileName = `${comercioId}-${Date.now()}.${fileExt}`;
        const { error: uploadError } = await supabase.storage.from("logos").upload(fileName, logoFile);
        if (uploadError) throw uploadError;
        logoPath = fileName;
      }
      const { error: updateError } = await supabase.from("comercio").update({
        descripcion: descripcion || null,
        logo_path: logoPath
      }).eq("id", comercioId);
      if (updateError) throw updateError;
      setStep(2);
    } catch (err) {
      setError(err.message || "Error al guardar");
    } finally {
      setLoading(false);
    }
  };
  const saveStep2 = async () => {
    setLoading(true);
    setError(null);
    try {
      await supabase.from("comercio_contacto").delete().eq("id_comercio", comercioId);
      const validContactos = contactos.filter((c) => c.valor.trim());
      if (validContactos.length > 0) {
        const { error: insertError } = await supabase.from("comercio_contacto").insert(
          validContactos.map((c) => ({
            id_comercio: comercioId,
            tipo: c.tipo,
            valor: c.valor.trim()
          }))
        );
        if (insertError) throw insertError;
      }
      setStep(3);
    } catch (err) {
      setError(err.message || "Error al guardar contactos");
    } finally {
      setLoading(false);
    }
  };
  const saveStep3 = async () => {
    setLoading(true);
    setError(null);
    try {
      await supabase.from("comercio_horario").delete().eq("id_comercio", comercioId);
      if (horarios.length > 0) {
        const { error: insertError } = await supabase.from("comercio_horario").insert(
          horarios.map((h) => ({
            id_comercio: comercioId,
            dia: h.dia,
            apertura: h.apertura,
            cierre: h.cierre
          }))
        );
        if (insertError) throw insertError;
      }
      setStep(4);
    } catch (err) {
      setError(err.message || "Error al guardar horarios");
    } finally {
      setLoading(false);
    }
  };
  const renderStep1 = () => /* @__PURE__ */ jsxs("div", { className: "space-y-6", children: [
    /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsx("h2", { className: "text-2xl font-bold text-gray-900", children: "Completá la información de tu comercio" }),
      /* @__PURE__ */ jsx("p", { className: "mt-2 text-gray-600", children: "Una buena descripción y un logo atractivo ayudan a que los clientes te encuentren." })
    ] }),
    /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsx("label", { className: "block text-sm font-medium text-gray-700", children: "Descripción de tu comercio" }),
      /* @__PURE__ */ jsx(
        "textarea",
        {
          value: descripcion,
          onChange: (e) => setDescripcion(e.target.value),
          rows: 4,
          placeholder: "Contanos qué hacés, qué ofrecés, tu historia...",
          className: "mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
        }
      )
    ] }),
    /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsx("label", { className: "block text-sm font-medium text-gray-700", children: "Logo de tu comercio" }),
      /* @__PURE__ */ jsxs("div", { className: "mt-1 flex items-center space-x-4", children: [
        logoPreview ? /* @__PURE__ */ jsx("img", { src: logoPreview, alt: "Logo preview", className: "h-20 w-20 rounded-lg object-cover" }) : /* @__PURE__ */ jsx("div", { className: "h-20 w-20 rounded-lg bg-gray-100 flex items-center justify-center", children: /* @__PURE__ */ jsx("svg", { className: "h-8 w-8 text-gray-400", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" }) }) }),
        /* @__PURE__ */ jsx(
          "input",
          {
            type: "file",
            accept: "image/*",
            onChange: handleLogoChange,
            className: "hidden",
            id: "logo-upload"
          }
        ),
        /* @__PURE__ */ jsx(
          "label",
          {
            htmlFor: "logo-upload",
            className: "cursor-pointer rounded-md bg-white px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 hover:bg-gray-50",
            children: logoPreview ? "Cambiar logo" : "Subir logo"
          }
        )
      ] })
    ] }),
    error && /* @__PURE__ */ jsx("p", { className: "text-sm text-red-600", children: error }),
    /* @__PURE__ */ jsx(
      "button",
      {
        onClick: saveStep1,
        disabled: loading,
        className: "w-full rounded-md bg-blue-600 px-4 py-3 text-white font-medium hover:bg-blue-700 disabled:bg-gray-400",
        children: loading ? "Guardando..." : "Continuar"
      }
    )
  ] });
  const renderStep2 = () => /* @__PURE__ */ jsxs("div", { className: "space-y-6", children: [
    /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsx("h2", { className: "text-2xl font-bold text-gray-900", children: "¿Cómo pueden contactarte?" }),
      /* @__PURE__ */ jsx("p", { className: "mt-2 text-gray-600", children: "Agregá los canales de contacto para que los clientes te encuentren fácil." })
    ] }),
    /* @__PURE__ */ jsx("div", { className: "space-y-4", children: contactos.map((contacto, index) => /* @__PURE__ */ jsxs("div", { className: "flex gap-2", children: [
      /* @__PURE__ */ jsxs(
        "select",
        {
          value: contacto.tipo,
          onChange: (e) => updateContacto(index, "tipo", e.target.value),
          className: "rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500",
          children: [
            /* @__PURE__ */ jsx("option", { value: "WHATSAPP", children: "WhatsApp" }),
            /* @__PURE__ */ jsx("option", { value: "INSTAGRAM", children: "Instagram" }),
            /* @__PURE__ */ jsx("option", { value: "FACEBOOK", children: "Facebook" }),
            /* @__PURE__ */ jsx("option", { value: "TELEGRAM", children: "Telegram" }),
            /* @__PURE__ */ jsx("option", { value: "WEBSITE", children: "Sitio web" }),
            /* @__PURE__ */ jsx("option", { value: "EMAIL", children: "Email" })
          ]
        }
      ),
      /* @__PURE__ */ jsx(
        "input",
        {
          type: "text",
          value: contacto.valor,
          onChange: (e) => updateContacto(index, "valor", e.target.value),
          placeholder: contacto.tipo === "WHATSAPP" ? "5491123456789" : contacto.tipo === "INSTAGRAM" ? "@tuusuario" : contacto.tipo === "EMAIL" ? "email@ejemplo.com" : "Valor",
          className: "flex-1 rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
        }
      ),
      contactos.length > 1 && /* @__PURE__ */ jsx(
        "button",
        {
          onClick: () => removeContacto(index),
          className: "rounded-md px-3 py-2 text-red-600 hover:bg-red-50",
          children: "✕"
        }
      )
    ] }, index)) }),
    /* @__PURE__ */ jsx(
      "button",
      {
        onClick: addContacto,
        className: "text-sm text-blue-600 hover:text-blue-700",
        children: "+ Agregar otro canal"
      }
    ),
    error && /* @__PURE__ */ jsx("p", { className: "text-sm text-red-600", children: error }),
    /* @__PURE__ */ jsxs("div", { className: "flex gap-3", children: [
      /* @__PURE__ */ jsx(
        "button",
        {
          onClick: () => setStep(1),
          className: "flex-1 rounded-md border border-gray-300 px-4 py-3 text-gray-700 font-medium hover:bg-gray-50",
          children: "Atrás"
        }
      ),
      /* @__PURE__ */ jsx(
        "button",
        {
          onClick: saveStep2,
          disabled: loading,
          className: "flex-1 rounded-md bg-blue-600 px-4 py-3 text-white font-medium hover:bg-blue-700 disabled:bg-gray-400",
          children: loading ? "Guardando..." : "Continuar"
        }
      )
    ] })
  ] });
  const renderStep3 = () => /* @__PURE__ */ jsxs("div", { className: "space-y-6", children: [
    /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsx("h2", { className: "text-2xl font-bold text-gray-900", children: "Horarios de atención" }),
      /* @__PURE__ */ jsx("p", { className: "mt-2 text-gray-600", children: "Configurá los días y horarios en que tu comercio está abierto." })
    ] }),
    /* @__PURE__ */ jsx("div", { className: "space-y-3", children: horarios.map((horario, index) => /* @__PURE__ */ jsxs("div", { className: "flex items-center gap-2", children: [
      /* @__PURE__ */ jsx(
        "select",
        {
          value: horario.dia,
          onChange: (e) => updateHorario(index, "dia", parseInt(e.target.value)),
          className: "rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500",
          children: DIAS_SEMANA.map((dia) => /* @__PURE__ */ jsx("option", { value: dia.value, children: dia.label }, dia.value))
        }
      ),
      /* @__PURE__ */ jsx(
        "input",
        {
          type: "time",
          value: horario.apertura,
          onChange: (e) => updateHorario(index, "apertura", e.target.value),
          className: "rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
        }
      ),
      /* @__PURE__ */ jsx("span", { className: "text-gray-500", children: "a" }),
      /* @__PURE__ */ jsx(
        "input",
        {
          type: "time",
          value: horario.cierre,
          onChange: (e) => updateHorario(index, "cierre", e.target.value),
          className: "rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
        }
      ),
      /* @__PURE__ */ jsx(
        "button",
        {
          onClick: () => removeHorario(index),
          className: "rounded-md px-3 py-2 text-red-600 hover:bg-red-50",
          children: "✕"
        }
      )
    ] }, index)) }),
    horarios.length < 7 && /* @__PURE__ */ jsx(
      "button",
      {
        onClick: addHorario,
        className: "text-sm text-blue-600 hover:text-blue-700",
        children: "+ Agregar otro día"
      }
    ),
    error && /* @__PURE__ */ jsx("p", { className: "text-sm text-red-600", children: error }),
    /* @__PURE__ */ jsxs("div", { className: "flex gap-3", children: [
      /* @__PURE__ */ jsx(
        "button",
        {
          onClick: () => setStep(2),
          className: "flex-1 rounded-md border border-gray-300 px-4 py-3 text-gray-700 font-medium hover:bg-gray-50",
          children: "Atrás"
        }
      ),
      /* @__PURE__ */ jsx(
        "button",
        {
          onClick: saveStep3,
          disabled: loading,
          className: "flex-1 rounded-md bg-blue-600 px-4 py-3 text-white font-medium hover:bg-blue-700 disabled:bg-gray-400",
          children: loading ? "Guardando..." : "Continuar"
        }
      )
    ] })
  ] });
  const renderStep4 = () => /* @__PURE__ */ jsxs("div", { className: "space-y-6", children: [
    /* @__PURE__ */ jsxs("div", { className: "text-center", children: [
      /* @__PURE__ */ jsx("div", { className: "mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100", children: /* @__PURE__ */ jsx("svg", { className: "h-8 w-8 text-green-600", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M5 13l4 4L19 7" }) }) }),
      /* @__PURE__ */ jsx("h2", { className: "mt-4 text-2xl font-bold text-gray-900", children: "¡Tu comercio está listo!" }),
      /* @__PURE__ */ jsx("p", { className: "mt-2 text-gray-600", children: "Ya completaste toda la información necesaria. Ahora es momento de empezar a promocionar." })
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "space-y-4", children: [
      /* @__PURE__ */ jsxs("div", { className: "rounded-lg border-2 border-blue-200 bg-blue-50 p-6", children: [
        /* @__PURE__ */ jsx("h3", { className: "text-lg font-semibold text-gray-900", children: "Creá tu primera promoción" }),
        /* @__PURE__ */ jsx("p", { className: "mt-2 text-sm text-gray-600", children: "Las promociones son la mejor forma de atraer clientes nuevos. Creá tu primera promo en minutos." }),
        /* @__PURE__ */ jsx(
          "a",
          {
            href: `/seller/promo/nuevo?comercio=${comercioId}`,
            className: "mt-4 inline-block w-full rounded-md bg-blue-600 px-4 py-3 text-center text-white font-medium hover:bg-blue-700",
            children: "Crear mi primera promoción"
          }
        )
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "rounded-lg border-2 border-purple-200 bg-purple-50 p-6", children: [
        /* @__PURE__ */ jsx("h3", { className: "text-lg font-semibold text-gray-900", children: "Mejorá a Plan Pro" }),
        /* @__PURE__ */ jsx("p", { className: "mt-2 text-sm text-gray-600", children: "Con el Plan Pro obtenés promociones destacadas, analytics avanzados y más visibilidad." }),
        /* @__PURE__ */ jsx(
          "a",
          {
            href: "/seller/plan-pro",
            className: "mt-4 inline-block w-full rounded-md bg-purple-600 px-4 py-3 text-center text-white font-medium hover:bg-purple-700",
            children: "Conocer Plan Pro"
          }
        )
      ] }),
      /* @__PURE__ */ jsx(
        "a",
        {
          href: "/seller/dashboard",
          className: "block text-center text-sm text-gray-600 hover:text-gray-800",
          children: "Ir al dashboard →"
        }
      )
    ] })
  ] });
  return /* @__PURE__ */ jsxs("div", { className: "mx-auto max-w-2xl px-4 py-8", children: [
    /* @__PURE__ */ jsxs("div", { className: "mb-8", children: [
      /* @__PURE__ */ jsxs("div", { className: "flex justify-between text-sm text-gray-600 mb-2", children: [
        /* @__PURE__ */ jsxs("span", { children: [
          "Paso ",
          step,
          " de 4"
        ] }),
        /* @__PURE__ */ jsxs("span", { children: [
          Math.round(step / 4 * 100),
          "%"
        ] })
      ] }),
      /* @__PURE__ */ jsx("div", { className: "h-2 bg-gray-200 rounded-full overflow-hidden", children: /* @__PURE__ */ jsx(
        "div",
        {
          className: "h-full bg-blue-600 transition-all duration-300",
          style: { width: `${step / 4 * 100}%` }
        }
      ) })
    ] }),
    step === 1 && renderStep1(),
    step === 2 && renderStep2(),
    step === 3 && renderStep3(),
    step === 4 && renderStep4()
  ] });
}

const $$Astro = createAstro();
const $$Onboarding = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Onboarding;
  const { user } = Astro2.locals;
  if (!user) {
    return Astro2.redirect("/login?redirect=/seller/onboarding");
  }
  const supabase = getSupabaseServerClient(Astro2.cookies);
  const { data: comercio } = await supabase.from("comercio").select("id").eq("id_vendedor", user.id).limit(1).maybeSingle();
  if (!comercio) {
    return Astro2.redirect("/seller/nuevo-comercio");
  }
  return renderTemplate`${renderComponent($$result, "Layout", $$Layout, { "title": "Complet\xE1 tu comercio \u2014 PromosApp" }, { "default": async ($$result2) => renderTemplate` ${renderComponent($$result2, "Header", $$Header, {})} ${maybeRenderHead()}<main class="flex-1 bg-sand-50"> ${renderComponent($$result2, "SellerOnboardingWizard", SellerOnboardingWizard, { "client:load": true, "comercioId": comercio.id, "client:component-hydration": "load", "client:component-path": "D:/PromosApp/PromosApp/src/components/SellerOnboardingWizard.tsx", "client:component-export": "default" })} </main> ` })}`;
}, "D:/PromosApp/PromosApp/src/pages/seller/onboarding.astro", void 0);

const $$file = "D:/PromosApp/PromosApp/src/pages/seller/onboarding.astro";
const $$url = "/seller/onboarding";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Onboarding,
  file: $$file,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
