import { jsxs, jsx, Fragment } from 'react/jsx-runtime';
import { useState, useRef, useEffect } from 'react';
import { g as getSupabaseBrowserClient } from './supabaseBrowser_C9DIWmla.mjs';

function AuthForm({ mode, redirectTo = "/" }) {
  const supabase = getSupabaseBrowserClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [isSeller, setIsSeller] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [calle, setCalle] = useState("");
  const [nro, setNro] = useState("");
  const [cityQuery, setCityQuery] = useState("");
  const [cityOptions, setCityOptions] = useState([]);
  const [selectedCity, setSelectedCity] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [infoMsg, setInfoMsg] = useState(null);
  const cityDebounceRef = useRef(null);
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
  async function ensureUsuario(userId) {
    const { error } = await supabase.from("usuario").update({ nombre: nombre.trim(), apellido: apellido.trim() }).eq("id", userId);
    if (error) throw error;
  }
  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      if (mode === "register") {
        if (isSeller && (!businessName.trim() || !calle.trim() || !selectedCity)) {
          throw new Error("Completá nombre del comercio, dirección y ciudad (elegida de la lista).");
        }
        let geoLat = null;
        let geoLon = null;
        if (isSeller) {
          const geoRes = await fetch(
            `/api/geocode-forward?address=${encodeURIComponent(`${calle} ${nro}`.trim())}&city=${encodeURIComponent(selectedCity.nombre)}`
          );
          const geo = await geoRes.json();
          if (geo.lat == null || geo.lon == null) {
            throw new Error(
              "No pudimos ubicar esa dirección en el mapa. Revisá que esté bien escrita e incluya la ciudad."
            );
          }
          geoLat = geo.lat;
          geoLon = geo.lon;
        }
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              nombre: nombre.trim(),
              apellido: apellido.trim(),
              full_name: `${nombre} ${apellido}`.trim(),
              ...isSeller ? {
                es_vendedor: true,
                comercio_nombre: businessName.trim(),
                comercio_id_ciudad: selectedCity.id,
                comercio_calle: calle.trim(),
                comercio_nro: nro.trim() || null,
                comercio_lat: geoLat,
                comercio_lon: geoLon
              } : {}
            }
          }
        });
        if (error) throw error;
        if (!data.session) {
          setInfoMsg(
            isSeller ? "¡Listo! Te enviamos un email para confirmar tu cuenta. Al confirmar, tu comercio queda dado de alta automáticamente." : "¡Listo! Te enviamos un email para confirmar tu cuenta antes de poder ingresar."
          );
          setLoading(false);
          return;
        }
        if (data.user) {
          await ensureUsuario(data.user.id);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      window.location.href = redirectTo;
    } catch (err) {
      setErrorMsg(err.message ?? "Algo salió mal. Probá de nuevo.");
      setLoading(false);
    }
  }
  async function handleGoogle() {
    setErrorMsg(null);
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/api/auth/callback?redirect=${encodeURIComponent(redirectTo)}` }
    });
  }
  return /* @__PURE__ */ jsxs("div", { className: "mx-auto w-full max-w-md", children: [
    /* @__PURE__ */ jsx("h1", { className: "font-display text-2xl font-bold", children: mode === "login" ? "Ingresá a tu cuenta" : "Creá tu cuenta" }),
    /* @__PURE__ */ jsx("button", { type: "button", onClick: handleGoogle, className: "btn-secondary mt-6 w-full", children: "Continuar con Google" }),
    /* @__PURE__ */ jsxs("div", { className: "my-5 flex items-center gap-3 text-sm text-ink-soft", children: [
      /* @__PURE__ */ jsx("span", { className: "h-px flex-1 bg-sand-300" }),
      "o con tu email",
      /* @__PURE__ */ jsx("span", { className: "h-px flex-1 bg-sand-300" })
    ] }),
    /* @__PURE__ */ jsxs("form", { onSubmit: handleSubmit, className: "flex flex-col gap-3", children: [
      mode === "register" && /* @__PURE__ */ jsxs("div", { className: "grid grid-cols-2 gap-3", children: [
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
        /* @__PURE__ */ jsx("label", { htmlFor: "email", className: "mb-1 block text-sm font-medium", children: "Email" }),
        /* @__PURE__ */ jsx(
          "input",
          {
            id: "email",
            type: "email",
            value: email,
            onChange: (e) => setEmail(e.target.value),
            required: true,
            className: "input-field"
          }
        )
      ] }),
      /* @__PURE__ */ jsxs("div", { children: [
        /* @__PURE__ */ jsx("label", { htmlFor: "password", className: "mb-1 block text-sm font-medium", children: "Contraseña" }),
        /* @__PURE__ */ jsx(
          "input",
          {
            id: "password",
            type: "password",
            value: password,
            onChange: (e) => setPassword(e.target.value),
            required: true,
            minLength: 6,
            className: "input-field"
          }
        )
      ] }),
      mode === "register" && /* @__PURE__ */ jsxs(Fragment, { children: [
        /* @__PURE__ */ jsxs("label", { className: "mt-1 flex items-center gap-2 text-sm font-medium", children: [
          /* @__PURE__ */ jsx(
            "input",
            {
              type: "checkbox",
              checked: isSeller,
              onChange: (e) => setIsSeller(e.target.checked),
              className: "rounded border-sand-300 text-brand focus:ring-brand"
            }
          ),
          "Soy vendedor"
        ] }),
        isSeller && /* @__PURE__ */ jsxs("div", { className: "flex flex-col gap-3 rounded-card border border-sand-300 bg-sand-100 p-4", children: [
          /* @__PURE__ */ jsxs("div", { children: [
            /* @__PURE__ */ jsx("label", { htmlFor: "businessName", className: "mb-1 block text-sm font-medium", children: "Nombre del comercio" }),
            /* @__PURE__ */ jsx(
              "input",
              {
                id: "businessName",
                value: businessName,
                onChange: (e) => setBusinessName(e.target.value),
                required: isSeller,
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
                  required: isSeller,
                  className: "input-field"
                }
              )
            ] }),
            /* @__PURE__ */ jsxs("div", { children: [
              /* @__PURE__ */ jsx("label", { htmlFor: "nro", className: "mb-1 block text-sm font-medium", children: "Número" }),
              /* @__PURE__ */ jsx(
                "input",
                {
                  id: "nro",
                  value: nro,
                  onChange: (e) => setNro(e.target.value),
                  className: "input-field"
                }
              )
            ] })
          ] }),
          /* @__PURE__ */ jsxs("div", { className: "relative", children: [
            /* @__PURE__ */ jsx("label", { htmlFor: "sellerCity", className: "mb-1 block text-sm font-medium", children: "Ciudad" }),
            /* @__PURE__ */ jsx(
              "input",
              {
                id: "sellerCity",
                value: cityQuery,
                onChange: (e) => setCityQuery(e.target.value),
                placeholder: "Empezá a escribir tu ciudad…",
                autoComplete: "off",
                required: isSeller,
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
          ] })
        ] })
      ] }),
      errorMsg && /* @__PURE__ */ jsx("p", { className: "text-sm text-brand-dark", children: errorMsg }),
      infoMsg && /* @__PURE__ */ jsx("p", { className: "text-sm text-moss", children: infoMsg }),
      /* @__PURE__ */ jsx("button", { type: "submit", disabled: loading, className: "btn-primary mt-2 w-full", children: loading ? "Enviando…" : mode === "login" ? "Ingresar" : "Crear cuenta" })
    ] }),
    /* @__PURE__ */ jsx("p", { className: "mt-5 text-center text-sm text-ink-soft", children: mode === "login" ? /* @__PURE__ */ jsxs(Fragment, { children: [
      "¿No tenés cuenta? ",
      /* @__PURE__ */ jsx("a", { href: "/register", className: "font-medium text-brand hover:underline", children: "Registrate" })
    ] }) : /* @__PURE__ */ jsxs(Fragment, { children: [
      "¿Ya tenés cuenta? ",
      /* @__PURE__ */ jsx("a", { href: "/login", className: "font-medium text-brand hover:underline", children: "Ingresá" })
    ] }) })
  ] });
}

export { AuthForm as A };
