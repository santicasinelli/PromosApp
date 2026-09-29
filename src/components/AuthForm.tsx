import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getSupabaseBrowserClient } from '../lib/supabaseBrowser';

interface Props {
  mode: 'login' | 'register';
  redirectTo?: string;
}

interface CityOption {
  id: string;
  nombre: string;
  provincia: string;
  pais: string;
}

export default function AuthForm({ mode, redirectTo = '/' }: Props) {
  const supabase = getSupabaseBrowserClient();

  // Si venimos de Google (callback → /register), prellenamos el formulario con
  // el email y el nombre que devolvió Google.
  const qp = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search);
  const prefillEmail = mode === 'register' ? qp?.get('email') ?? '' : '';
  const prefillNombre = mode === 'register' ? qp?.get('nombre') ?? '' : '';
  const prefillApellido = mode === 'register' ? qp?.get('apellido') ?? '' : '';

  const [email, setEmail] = useState(prefillEmail);
  const [password, setPassword] = useState('');
  const [nombre, setNombre] = useState(prefillNombre);
  const [apellido, setApellido] = useState(prefillApellido);
  const [isSeller, setIsSeller] = useState(false);
  const [businessName, setBusinessName] = useState('');
  const [calle, setCalle] = useState('');
  const [nro, setNro] = useState('');

  const [cityQuery, setCityQuery] = useState('');
  const [cityOptions, setCityOptions] = useState<CityOption[]>([]);
  const [selectedCity, setSelectedCity] = useState<CityOption | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const cityDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Si el callback de OAuth falló, Supabase redirige acá con `auth_error` y lo
  // mostramos en lugar de dejar un redirect silencioso.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authError = params.get('auth_error');
    if (authError) setErrorMsg(authError);
    if (params.get('origin') === 'google') {
      setInfoMsg('Tu mail ya está verificado con Google. Completá tus datos para terminar el registro.');
    }
  }, []);

  // Autocomplete de ciudad: `registrar_comercio` necesita el id real de
  // `ciudad`, así que la selección tiene que salir de esta lista, no de un
  // texto libre.
  useEffect(() => {
    setSelectedCity((prev) => (prev && prev.nombre === cityQuery ? prev : null));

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

  function pickCity(option: CityOption) {
    setSelectedCity(option);
    setCityQuery(option.nombre);
    setCityOptions([]);
  }

  async function ensureUsuario(userId: string) {
    // El trigger `on_auth_user_created` (SECURITY DEFINER) ya crea la fila en
    // `usuario` apenas se crea el auth user, con tipo='C' y
    // fecha_creacion=now() por default. El rol `authenticated` NO tiene
    // permiso de columna sobre `tipo` ni `fecha_creacion` (a propósito: solo
    // el trigger y `registrar_comercio` pueden tocarlos). Acá solo
    // actualizamos nombre/apellido por si el trigger no los parseó bien
    // desde el metadata de signUp.
    const { error } = await supabase
      .from('usuario')
      .update({ nombre: nombre.trim(), apellido: apellido.trim() })
      .eq('id', userId);
    if (error) throw error;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      if (mode === 'register') {
        if (isSeller && (!businessName.trim() || !calle.trim() || !selectedCity)) {
          throw new Error('Completá nombre del comercio, dirección y ciudad (elegida de la lista).');
        }

        // Geocodificamos ANTES del signUp: como Supabase pide confirmación por
        // email, `signUp()` no devuelve sesión acá y `registrar_comercio` (que
        // depende de auth.uid()) no podría correrse. El alta del comercio la
        // hace el trigger `handle_new_user` (SECURITY DEFINER) a partir de este
        // metadata, dentro de la misma transacción que crea el auth user.
        let geoLat: number | null = null;
        let geoLon: number | null = null;
        if (isSeller) {
          const geoRes = await fetch(
            `/api/geocode-forward?address=${encodeURIComponent(`${calle} ${nro}`.trim())}&city=${encodeURIComponent(selectedCity!.nombre)}`,
          );
          const geo = await geoRes.json();
          if (geo.lat == null || geo.lon == null) {
            throw new Error(
              'No pudimos ubicar esa dirección en el mapa. Revisá que esté bien escrita e incluya la ciudad.',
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
              ...(isSeller
                ? {
                    es_vendedor: true,
                    comercio_nombre: businessName.trim(),
                    comercio_id_ciudad: selectedCity!.id,
                    comercio_calle: calle.trim(),
                    comercio_nro: nro.trim() || null,
                    comercio_lat: geoLat,
                    comercio_lon: geoLon,
                  }
                : {}),
            },
          },
        });
        if (error) throw error;

        if (!data.session) {
          // Supabase pide confirmación por email antes de dar sesión. La fila de
          // `usuario` (y `comercio` con tipo='V' si era vendedor) ya la creó el
          // trigger `handle_new_user`; solo falta que confirme el email.
          setInfoMsg(
            isSeller
              ? '¡Listo! Te enviamos un email para confirmar tu cuenta. Al confirmar, tu comercio queda dado de alta automáticamente.'
              : '¡Listo! Te enviamos un email para confirmar tu cuenta antes de poder ingresar.',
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
    } catch (err: any) {
      setErrorMsg(err.message ?? 'Algo salió mal. Probá de nuevo.');
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setErrorMsg(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/api/auth/callback?redirect=${encodeURIComponent(redirectTo)}` },
      });
      if (error) throw error;
    } catch (err: any) {
      setErrorMsg(
        err.message ?? 'No pudimos iniciar sesión con Google. Comprobá que el proveedor esté configurado en Supabase.',
      );
    }
  }

  return (
    <div className="mx-auto w-full max-w-md">
      <h1 className="font-display text-2xl font-bold">
        {mode === 'login' ? 'Ingresá a tu cuenta' : 'Creá tu cuenta'}
      </h1>

      <button type="button" onClick={handleGoogle} className="btn-secondary mt-6 w-full">
        Continuar con Google
      </button>

      <div className="my-5 flex items-center gap-3 text-sm text-ink-soft">
        <span className="h-px flex-1 bg-sand-300" />
        o con tu email
        <span className="h-px flex-1 bg-sand-300" />
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {mode === 'register' && (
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
              <label htmlFor="apellido" className="mb-1 block text-sm font-medium">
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

        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1 block text-sm font-medium">
            Contraseña
          </label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            className="input-field"
          />
        </div>

        {mode === 'register' && (
          <>
            <label className="mt-1 flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={isSeller}
                onChange={(e) => setIsSeller(e.target.checked)}
                className="rounded border-sand-300 text-brand focus:ring-brand"
              />
              Soy vendedor
            </label>

            {isSeller && (
              <div className="flex flex-col gap-3 rounded-card border border-sand-300 bg-sand-100 p-4">
                <div>
                  <label htmlFor="businessName" className="mb-1 block text-sm font-medium">
                    Nombre del comercio
                  </label>
                  <input
                    id="businessName"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    required={isSeller}
                    className="input-field"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label htmlFor="calle" className="mb-1 block text-sm font-medium">
                      Calle
                    </label>
                    <input
                      id="calle"
                      value={calle}
                      onChange={(e) => setCalle(e.target.value)}
                      required={isSeller}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label htmlFor="nro" className="mb-1 block text-sm font-medium">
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
                  <label htmlFor="sellerCity" className="mb-1 block text-sm font-medium">
                    Ciudad
                  </label>
                  <input
                    id="sellerCity"
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder="Empezá a escribir tu ciudad…"
                    autoComplete="off"
                    required={isSeller}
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
                            {c.nombre} <span className="text-ink-soft">— {c.provincia}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {!selectedCity && cityQuery.trim().length >= 2 && (
                    <p className="mt-1 text-xs text-ink-soft">Elegí una ciudad de la lista.</p>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {errorMsg && <p className="text-sm text-brand-dark">{errorMsg}</p>}
        {infoMsg && <p className="text-sm text-moss">{infoMsg}</p>}

        <button type="submit" disabled={loading} className="btn-primary mt-2 w-full">
          {loading ? 'Enviando…' : mode === 'login' ? 'Ingresar' : 'Crear cuenta'}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-ink-soft">
        {mode === 'login' ? (
          <>¿No tenés cuenta? <a href="/register" className="font-medium text-brand hover:underline">Registrate</a></>
        ) : (
          <>¿Ya tenés cuenta? <a href="/login" className="font-medium text-brand hover:underline">Ingresá</a></>
        )}
      </p>
    </div>
  );
}
