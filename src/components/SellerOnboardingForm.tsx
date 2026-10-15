import { useEffect, useRef, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "../lib/supabaseBrowser";
import { normalizeUrl } from "../lib/url";

interface CityOption {
  id: string;
  nombre: string;
  provincia: string;
  pais: string;
}

/** Un comercio con local físico se ubica en el mapa; uno solo online, no. */
type TipoComercio = "fisico" | "online";

export default function SellerOnboardingForm() {
  const supabase = getSupabaseBrowserClient();

  const [needsProfile, setNeedsProfile] = useState(false);
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");

  // Primera pregunta: define si después pide dirección o URL.
  const [tipoComercio, setTipoComercio] = useState<TipoComercio | null>(null);

  const [businessName, setBusinessName] = useState("");
  const [webUrl, setWebUrl] = useState("");
  const [calle, setCalle] = useState("");
  const [nro, setNro] = useState("");

  const [cityQuery, setCityQuery] = useState("");
  const [cityOptions, setCityOptions] = useState<CityOption[]>([]);
  const [selectedCity, setSelectedCity] = useState<CityOption | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Cuando el comercio queda creado, reemplazamos el formulario por la pantalla
  // de éxito (con el mes de Plan Pro de regalo que otorga la base).
  const [created, setCreated] = useState<{ nombre: string; proHasta: string | null } | null>(null);
  const cityDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const esOnline = tipoComercio === "online";

  // El registro de `usuario` normalmente ya pasó en el alta (AuthForm), pero
  // si vino por Google o confirmó el email más tarde, puede que todavía no
  // exista la fila: la completamos acá antes de crear el comercio.
  useEffect(() => {
    async function check() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: existing } = await supabase
        .from("usuario")
        .select("id")
        .eq("id", user.id)
        .maybeSingle();

      if (!existing) {
        setNeedsProfile(true);
        const fullName =
          (user.user_metadata?.full_name as string | undefined) ?? "";
        const [first, ...rest] = fullName.trim().split(/\s+/).filter(Boolean);
        setNombre(first ?? "");
        setApellido(rest.join(" "));
      }
    }
    check();
  }, [supabase]);

  useEffect(() => {
    setSelectedCity((prev) =>
      prev && prev.nombre === cityQuery ? prev : null,
    );

    if (cityDebounceRef.current) clearTimeout(cityDebounceRef.current);
    if (cityQuery.trim().length < 2) {
      setCityOptions([]);
      return;
    }
    cityDebounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/ciudades?q=${encodeURIComponent(cityQuery.trim())}`,
        );
        const data = await res.json();
        setCityOptions(Array.isArray(data) ? data : []);
      } catch {
        setCityOptions([]);
      }
    }, 250);
  }, [cityQuery]);

  function pickCity(option: CityOption) {
    setSelectedCity(option);
    setCityQuery(option.nombre);
    setCityOptions([]);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!tipoComercio) {
      setErrorMsg(
        "Elegí si tu comercio tiene un local físico o es solo online.",
      );
      return;
    }

    if (!businessName.trim()) {
      setErrorMsg("Completá el nombre del comercio.");
      return;
    }

    // Un comercio solo online no tiene dónde canjear en el local: la web queda
    // en `comercio.web`, que es lo que muestra la ficha del comercio.
    let web: string | null = null;
    if (esOnline) {
      web = normalizeUrl(webUrl);
      if (!web) {
        setErrorMsg("Completá la web de tu comercio (ej.: mitienda.com).");
        return;
      }
    } else if (!selectedCity) {
      setErrorMsg("Elegí la ciudad de tu comercio de la lista.");
      return;
    }

    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("No autenticado.");

      if (needsProfile) {
        if (!nombre.trim() || !apellido.trim()) {
          throw new Error("Completá tu nombre y apellido.");
        }
        // tipo y fecha_creacion tienen defaults en la tabla y además el rol
        // `authenticated` no tiene permiso de columna sobre ellas (solo el
        // trigger `handle_new_user` y el RPC `registrar_comercio` pueden
        // tocarlas); solo insertamos las columnas permitidas.
        const { error: usuarioError } = await supabase.from("usuario").insert({
          id: user.id,
          nombre: nombre.trim(),
          apellido: apellido.trim(),
          mail: user.email,
        });
        if (usuarioError) throw usuarioError;
      }

      // Geocodificamos solo si hay local: la coordenada se usa para mostrar el
      // comercio en el mapa y calcular distancias.
      let lat: number | null = null;
      let lon: number | null = null;
      if (!esOnline) {
        const geoRes = await fetch(
          `/api/geocode-forward?address=${encodeURIComponent(`${calle} ${nro}`.trim())}&city=${encodeURIComponent(selectedCity!.nombre)}`,
        );
        const geo = await geoRes.json();
        if (geo.lat == null || geo.lon == null) {
          throw new Error(
            "No pudimos ubicar esa dirección. Revisá que esté bien escrita.",
          );
        }
        lat = geo.lat;
        lon = geo.lon;
      }

      const { error } = await supabase.rpc("registrar_comercio", {
        p_nombre: businessName.trim(),
        p_descripcion: null,
        p_id_ciudad: esOnline ? null : selectedCity!.id,
        p_calle: esOnline ? null : calle.trim(),
        p_nro: esOnline ? null : nro.trim() || null,
        p_codigo_postal: null,
        p_lat: lat,
        p_lon: lon,
        p_online: esOnline,
        p_web: esOnline ? web : null,
      });
      if (error) throw error;

      // El mes de Plan Pro de regalo lo otorga un trigger en la base al crear el
      // comercio. Lo leemos para mostrar hasta cuándo dura en la pantalla de
      // éxito (si falla, mostramos el texto genérico de "30 días").
      let proHasta: string | null = null;
      const { data: sub } = await supabase
        .from("suscripcion")
        .select("fin")
        .eq("id_vendedor", user.id)
        .eq("estado", "ACTIVE")
        .order("inicio", { ascending: false })
        .limit(1)
        .maybeSingle();
      proHasta = (sub as { fin: string | null } | null)?.fin ?? null;

      setLoading(false);
      setCreated({ nombre: businessName.trim(), proHasta });
    } catch (err: any) {
      setErrorMsg(err.message ?? "Algo salió mal.");
      setLoading(false);
    }
  }

  if (created) {
    const hasta = created.proHasta
      ? new Date(created.proHasta).toLocaleDateString("es-AR", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : null;

    return (
      <div className="mx-auto w-full max-w-lg">
        <div className="overflow-hidden rounded-card border border-sand-300 bg-white shadow-card">
          <div className="flex flex-col items-center gap-3 bg-gradient-to-b from-brand-light to-white px-6 pb-7 pt-9 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand text-white shadow-card">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-8 w-8"
                aria-hidden="true"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </span>
            <h1 className="font-display text-2xl font-bold text-ink">
              ¡Tu comercio quedó registrado!
            </h1>
            <p className="max-w-sm text-sm text-ink-soft">
              <span className="font-semibold text-ink">{created.nombre}</span> ya
              forma parte de PromosApp. Ahora cargá tu primera promo y empezá a
              recibir clientes.
            </p>
          </div>

          <div className="px-6 py-6">
            <div className="rounded-card border border-brand/30 bg-brand-light/60 p-4">
              <div className="flex items-start gap-3">
                <span className="text-2xl leading-none" aria-hidden="true">
                  🎁
                </span>
                <div>
                  <p className="font-display text-lg font-bold text-brand-dark">
                    Tenés 1 mes de Plan Pro gratis
                  </p>
                  <p className="mt-1 text-sm text-ink-soft">
                    {hasta
                      ? `Se activó automáticamente y vence el ${hasta}.`
                      : "Se activó automáticamente por 30 días."}{" "}
                    Publicá promos sin costo, con destacados y difusión en
                    Instagram a precio Pro.
                  </p>
                </div>
              </div>
            </div>

            <a href="/seller/dashboard" className="btn-primary mt-5 w-full">
              Ir a mi panel
            </a>
            <a href="/seller/promo/nuevo" className="btn-secondary mt-2 w-full">
              Crear mi primera promo
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto flex w-full max-w-md flex-col gap-3"
    >
      <h1 className="mb-6 text-center font-display text-2xl font-bold">
        Registrá tu comercio
      </h1>
      {needsProfile && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="nombre" className="mb-1 block text-sm font-medium">
              Nombre
            </label>
            <input
              id="nombre"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
              className="input-field"
            />
          </div>
          <div>
            <label
              htmlFor="apellido"
              className="mb-1 block text-sm font-medium"
            >
              Apellido
            </label>
            <input
              id="apellido"
              value={apellido}
              onChange={(e) => setApellido(e.target.value)}
              required
              className="input-field"
            />
          </div>
        </div>
      )}

      <fieldset>
        <legend className="mb-1 block text-sm font-medium">
          ¿Tu comercio tiene un local físico?
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {[
            {
              valor: "fisico" as const,
              titulo: "Sí, tiene local",
              ayuda: "Va a aparecer en el mapa.",
            },
            {
              valor: "online" as const,
              titulo: "No, es solo online",
              ayuda: "Se canjea por tu web.",
            },
          ].map((opcion) => (
            <label
              key={opcion.valor}
              className={`cursor-pointer rounded-card border px-3 py-2.5 transition-colors ${
                tipoComercio === opcion.valor
                  ? "border-brand bg-brand/5"
                  : "border-sand-300 hover:bg-sand-50"
              }`}
            >
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name="tipoComercio"
                  value={opcion.valor}
                  checked={tipoComercio === opcion.valor}
                  onChange={() => {
                    setTipoComercio(opcion.valor);
                    setErrorMsg(null);
                  }}
                  className="border-sand-300 text-brand focus:ring-brand"
                />
                <span className="text-sm font-medium">{opcion.titulo}</span>
              </span>
              <span className="mt-0.5 block text-xs text-ink-soft">
                {opcion.ayuda}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {tipoComercio && (
        <>
          <div>
            <label
              htmlFor="businessName"
              className="mb-1 block text-sm font-medium"
            >
              Nombre del comercio
            </label>
            <input
              id="businessName"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              required
              className="input-field"
            />
          </div>

          {esOnline ? (
            <div>
              <label
                htmlFor="webUrl"
                className="mb-1 block text-sm font-medium"
              >
                Web de tu comercio
              </label>
              <input
                id="webUrl"
                type="url"
                value={webUrl}
                onChange={(e) => setWebUrl(e.target.value)}
                placeholder="mitienda.com"
                autoComplete="url"
                required
                className="input-field"
              />
              <p className="mt-1 text-xs text-ink-soft">
                Es donde los clientes van a canjear tus promociones.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label
                    htmlFor="calle"
                    className="mb-1 block text-sm font-medium"
                  >
                    Calle
                  </label>
                  <input
                    id="calle"
                    value={calle}
                    onChange={(e) => setCalle(e.target.value)}
                    placeholder="Nombre de la calle"
                    required
                    className="input-field"
                  />
                </div>
                <div>
                  <label
                    htmlFor="nro"
                    className="mb-1 block text-sm font-medium"
                  >
                    Número
                  </label>
                  <input
                    id="nro"
                    value={nro}
                    onChange={(e) => setNro(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="relative">
                <label
                  htmlFor="city"
                  className="mb-1 block text-sm font-medium"
                >
                  Ciudad
                </label>
                <input
                  id="city"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder="Empezá a escribir tu ciudad…"
                  autoComplete="off"
                  required
                  className="input-field"
                />
                {cityOptions.length > 0 && (
                  <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-card border border-sand-300 bg-white shadow-card">
                    {cityOptions.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => pickCity(c)}
                          className="block w-full px-3 py-2 text-left text-sm hover:bg-sand-100"
                        >
                          {c.nombre}{" "}
                          <span className="text-ink-soft">— {c.provincia}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {!selectedCity && cityQuery.trim().length >= 2 && (
                  <p className="mt-1 text-xs text-ink-soft">
                    Elegí una ciudad de la lista.
                  </p>
                )}
              </div>
            </>
          )}
        </>
      )}

      {errorMsg && <p className="text-sm text-brand-dark">{errorMsg}</p>}

      <button
        type="submit"
        disabled={loading}
        className="btn-primary mt-2 w-full"
      >
        {loading ? "Creando comercio…" : "Registrar mi comercio"}
      </button>
    </form>
  );
}
