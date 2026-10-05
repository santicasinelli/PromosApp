import { useEffect, useRef, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "../lib/supabaseBrowser";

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

  /** Acepta `www.tienda.com` o `https://tienda.com` y devuelve una URL usable. */
  function normalizeUrl(raw: string): string | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    try {
      const url = new URL(withProtocol);
      // Evita que "https://hola" cuente como una web válida.
      if (!url.hostname.includes(".")) return null;
      return url.toString();
    } catch {
      return null;
    }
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
    // como contacto tipo WEBSITE, que es lo que muestra `ContactLogos` en la
    // ficha del comercio.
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

      const { data: creado, error } = await supabase.rpc("registrar_comercio", {
        p_nombre: businessName.trim(),
        p_descripcion: null,
        p_id_ciudad: esOnline ? null : selectedCity!.id,
        p_calle: esOnline ? null : calle.trim(),
        p_nro: esOnline ? null : nro.trim() || null,
        p_codigo_postal: null,
        p_lat: lat,
        p_lon: lon,
        p_online: esOnline,
      });
      if (error) throw error;

      const comercioId = (creado as unknown as { id: string }[] | null)?.[0]
        ?.id;
      if (esOnline && comercioId) {
        const { error: contactoError } = await supabase
          .from("comercio_contacto")
          .insert({ id_comercio: comercioId, tipo: "WEBSITE", valor: web });
        if (contactoError) throw contactoError;
      }

      window.location.href = "/seller/dashboard";
    } catch (err: any) {
      setErrorMsg(err.message ?? "Algo salió mal.");
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto flex w-full max-w-md flex-col gap-3"
    >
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
