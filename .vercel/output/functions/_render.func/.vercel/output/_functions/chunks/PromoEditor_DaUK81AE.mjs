import { jsxs, jsx, Fragment } from 'react/jsx-runtime';
import { useState, useRef, useEffect, useCallback } from 'react';
import { P as PromoCardReact } from './PromoCardReact_9yuZufRT.mjs';
import { g as getSupabaseBrowserClient } from './supabaseBrowser_C9DIWmla.mjs';

const supabase = getSupabaseBrowserClient();
const EMPTY_FORM = {
  nombre: "",
  descripcion: "",
  image_url: "",
  id_categoria: null,
  precio: "",
  id_oferta: null,
  oferta_personalizada: "",
  exclusiva: false,
  codigo: ""
};
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
function PromoEditor({
  promoId: initialId,
  businessName
}) {
  const [promoId, setPromoId] = useState(initialId);
  const [form, setForm] = useState(EMPTY_FORM);
  const [categories, setCategories] = useState([]);
  const [ofertas, setOfertas] = useState([]);
  const [saveState, setSaveState] = useState("idle");
  const [ready, setReady] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const fileInputRef = useRef(null);
  const dirtyRef = useRef(false);
  const debounceRef = useRef(null);
  useEffect(() => {
    fetch("/api/categories").then((r) => r.json()).then(setCategories).catch(() => setCategories([]));
    fetch("/api/ofertas").then((r) => r.json()).then(setOfertas).catch(() => setOfertas([]));
  }, []);
  useEffect(() => {
    async function init() {
      if (initialId) {
        const res = await fetch(`/api/seller/promos/${initialId}`);
        const data = await res.json();
        if (data.promo) {
          setForm({
            nombre: data.promo.nombre ?? "",
            descripcion: data.promo.descripcion ?? "",
            image_url: data.promo.image_url ?? "",
            id_categoria: data.promo.id_categoria ?? null,
            precio: data.promo.precio?.toString() ?? "",
            id_oferta: data.promo.id_oferta ?? null,
            oferta_personalizada: data.promo.oferta_personalizada ?? "",
            exclusiva: data.promo.exclusiva ?? false,
            codigo: data.promo.codigo ?? ""
          });
        }
      } else {
        const res = await fetch("/api/seller/promos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre: "Nueva promoción sin título" })
        });
        const data = await res.json();
        if (data.promo?.id) {
          setPromoId(data.promo.id);
          setForm((f) => ({ ...f, nombre: data.promo.nombre }));
          window.history.replaceState({}, "", `/seller/promo/${data.promo.id}`);
        }
      }
      setReady(true);
    }
    init();
  }, [initialId]);
  useEffect(() => {
    if (!ready || !promoId) return;
    dirtyRef.current = true;
    setSaveState("idle");
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setSaveState("saving");
      try {
        const res = await fetch(`/api/seller/promos/${promoId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nombre: form.nombre,
            descripcion: form.descripcion,
            image_url: form.image_url || null,
            id_categoria: form.id_categoria,
            precio: form.precio ? Number(form.precio) : null,
            // Regla de la base: o bien `id_oferta`, o bien `oferta_personalizada`
            // (nunca ambas) — se valida recién al publicar, pero lo mandamos
            // ya limpio para que el checkout no falle después.
            id_oferta: form.oferta_personalizada.trim() ? null : form.id_oferta,
            oferta_personalizada: form.oferta_personalizada.trim() || null,
            exclusiva: form.exclusiva,
            codigo: form.exclusiva ? form.codigo.trim().toUpperCase() || null : null
          })
        });
        if (!res.ok) throw new Error();
        dirtyRef.current = false;
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    }, 900);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [form, promoId, ready]);
  useEffect(() => {
    function handler(e) {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);
  function update(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }
  const handleImageUpload = useCallback(async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    if (!ALLOWED_TYPES.includes(file.type)) {
      setUploadError("Formato no permitido. Usá JPG, PNG o WebP.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setUploadError("La imagen supera los 5 MB.");
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const fileName = `${promoId || "temp"}_${Date.now()}.${ext}`;
      const filePath = `promos/${fileName}`;
      const { data, error } = await supabase.storage.from("promo-images").upload(filePath, file, { contentType: file.type });
      if (error) throw error;
      const { data: urlData } = supabase.storage.from("promo-images").getPublicUrl(filePath);
      update("image_url", urlData.publicUrl);
    } catch (err) {
      setUploadError(err.message || "Error al subir la imagen");
    } finally {
      setUploading(false);
    }
  }, [promoId]);
  const previewPromo = {
    id: promoId ?? "preview",
    title: form.nombre || "Título de tu promoción",
    image_url: form.image_url || null,
    original_price: null,
    promo_price: form.precio ? Number(form.precio) : null,
    is_gold: false,
    seller: { id: "preview", business_name: businessName, city: "" }
  };
  return /* @__PURE__ */ jsxs("div", { className: "mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-2", children: [
    /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsxs("div", { className: "mb-4 flex items-center justify-between", children: [
        /* @__PURE__ */ jsx("h1", { className: "font-display text-xl font-bold", children: "Crear publicación" }),
        /* @__PURE__ */ jsxs("span", { className: "text-xs text-ink-soft", children: [
          saveState === "saving" && "Guardando…",
          saveState === "saved" && "Guardado en Borradores ✓",
          saveState === "error" && "Error al guardar, reintentando…"
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { className: "flex flex-col gap-3", children: [
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("label", { htmlFor: "nombre", className: "mb-1 block text-sm font-medium", children: "Título" }),
          /* @__PURE__ */ jsx(
            "input",
            {
              id: "nombre",
              value: form.nombre,
              onChange: (e) => update("nombre", e.target.value),
              className: "input-field",
              placeholder: "Ej: Pizza grande + bebida 2x1"
            }
          )
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("label", { htmlFor: "descripcion", className: "mb-1 block text-sm font-medium", children: "Descripción" }),
          /* @__PURE__ */ jsx(
            "textarea",
            {
              id: "descripcion",
              value: form.descripcion,
              onChange: (e) => update("descripcion", e.target.value),
              rows: 3,
              className: "input-field",
              placeholder: "Condiciones, días válidos, etc."
            }
          )
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("label", { className: "mb-1 block text-sm font-medium", children: "Imagen de la promo" }),
          /* @__PURE__ */ jsx(
            "input",
            {
              ref: fileInputRef,
              type: "file",
              accept: "image/jpeg,image/png,image/webp",
              onChange: handleImageUpload,
              className: "hidden"
            }
          ),
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              onClick: () => fileInputRef.current?.click(),
              disabled: uploading,
              className: "input-field flex w-full items-center justify-center gap-2",
              children: uploading ? /* @__PURE__ */ jsxs(Fragment, { children: [
                /* @__PURE__ */ jsxs("svg", { className: "h-5 w-5 animate-spin", viewBox: "0 0 24 24", fill: "none", children: [
                  /* @__PURE__ */ jsx("circle", { className: "opacity-25", cx: "12", cy: "12", r: "10", stroke: "currentColor", strokeWidth: "4" }),
                  /* @__PURE__ */ jsx("path", { className: "opacity-75", fill: "currentColor", d: "M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" })
                ] }),
                "Subiendo..."
              ] }) : /* @__PURE__ */ jsxs(Fragment, { children: [
                /* @__PURE__ */ jsx("svg", { className: "h-5 w-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: /* @__PURE__ */ jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" }) }),
                form.image_url ? "Cambiar imagen" : "Subir imagen"
              ] })
            }
          ),
          uploadError && /* @__PURE__ */ jsx("p", { className: "mt-1 text-xs text-red-600", children: uploadError }),
          /* @__PURE__ */ jsx("p", { className: "mt-1 text-xs text-ink-soft", children: "JPG, PNG o WebP. Máximo 5 MB." }),
          form.image_url && /* @__PURE__ */ jsx("div", { className: "mt-2", children: /* @__PURE__ */ jsx(
            "img",
            {
              src: form.image_url,
              alt: "Preview",
              className: "h-32 w-32 rounded-lg object-cover"
            }
          ) })
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("label", { htmlFor: "category", className: "mb-1 block text-sm font-medium", children: "Categoría" }),
          /* @__PURE__ */ jsxs(
            "select",
            {
              id: "category",
              value: form.id_categoria ?? "",
              onChange: (e) => update("id_categoria", e.target.value || null),
              className: "input-field",
              children: [
                /* @__PURE__ */ jsx("option", { value: "", children: "Elegí una categoría" }),
                categories.map((c) => /* @__PURE__ */ jsx("option", { value: c.id, children: c.nombre }, c.id))
              ]
            }
          )
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("label", { htmlFor: "precio", className: "mb-1 block text-sm font-medium", children: "Precio" }),
          /* @__PURE__ */ jsx(
            "input",
            {
              id: "precio",
              type: "number",
              min: 0,
              value: form.precio,
              onChange: (e) => update("precio", e.target.value),
              className: "input-field"
            }
          )
        ] }),
        /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("label", { htmlFor: "oferta", className: "mb-1 block text-sm font-medium", children: "Tipo de oferta" }),
          /* @__PURE__ */ jsxs(
            "select",
            {
              id: "oferta",
              value: form.oferta_personalizada.trim() ? "" : form.id_oferta ?? "",
              disabled: !!form.oferta_personalizada.trim(),
              onChange: (e) => update("id_oferta", e.target.value || null),
              className: "input-field",
              children: [
                /* @__PURE__ */ jsx("option", { value: "", children: "Elegí una oferta estándar" }),
                ofertas.map((o) => /* @__PURE__ */ jsx("option", { value: o.id, children: o.nombre }, o.id))
              ]
            }
          ),
          /* @__PURE__ */ jsx(
            "input",
            {
              value: form.oferta_personalizada,
              onChange: (e) => update("oferta_personalizada", e.target.value),
              className: "input-field mt-2",
              placeholder: "…o escribí una oferta personalizada (reemplaza la de arriba)"
            }
          )
        ] }),
        /* @__PURE__ */ jsxs("label", { className: "flex items-center gap-2 text-sm font-medium", children: [
          /* @__PURE__ */ jsx(
            "input",
            {
              type: "checkbox",
              checked: form.exclusiva,
              onChange: (e) => update("exclusiva", e.target.checked),
              className: "rounded border-sand-300 text-brand focus:ring-brand"
            }
          ),
          "Promo exclusiva (con código de 6 caracteres)"
        ] }),
        form.exclusiva && /* @__PURE__ */ jsxs("div", { children: [
          /* @__PURE__ */ jsx("label", { htmlFor: "codigo", className: "mb-1 block text-sm font-medium", children: "Código exclusivo" }),
          /* @__PURE__ */ jsx(
            "input",
            {
              id: "codigo",
              value: form.codigo,
              maxLength: 6,
              onChange: (e) => update("codigo", e.target.value.toUpperCase()),
              className: "input-field uppercase",
              placeholder: "Ej: A7K92B"
            }
          )
        ] }),
        /* @__PURE__ */ jsx("a", { href: "/seller/dashboard", className: "btn-secondary mt-2 w-full", children: "Volver a Mis promociones" }),
        promoId && /* @__PURE__ */ jsx("a", { href: `/checkout?promo=${promoId}`, className: "btn-primary w-full", children: "Continuar a publicar" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsx("p", { className: "mb-3 text-sm font-medium text-ink-soft", children: "Así se va a ver en la app" }),
      /* @__PURE__ */ jsx("div", { className: "sticky top-24 w-64", children: /* @__PURE__ */ jsx(PromoCardReact, { promo: previewPromo }) })
    ] })
  ] });
}

export { PromoEditor as P };
