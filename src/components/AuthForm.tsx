import { useEffect, useState, type FormEvent } from 'react';
import { getSupabaseBrowserClient } from '../lib/supabaseBrowser';

interface Props {
  mode: 'login' | 'register';
  redirectTo?: string;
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

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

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
        // El registro solo define la cuenta y si es vendedor. Los datos del
        // comercio (nombre, dirección y ciudad) se piden después, en
        // /seller/nuevo-comercio, y se editan en /seller/onboarding: por eso
        // acá no se geocodifica nada. El trigger `handle_new_user` marca
        // `usuario.tipo='V'` y deja el alta del comercio para ese paso.
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            // Si Supabase pide confirmar el email, el link vuelve por acá. Sin
            // esto el vendedor caería en el home sin saber que le falta cargar
            // el comercio.
            emailRedirectTo: `${window.location.origin}/api/auth/callback?redirect=${encodeURIComponent(
              isSeller ? '/seller/nuevo-comercio' : redirectTo,
            )}`,
            data: {
              nombre: nombre.trim(),
              apellido: apellido.trim(),
              full_name: `${nombre} ${apellido}`.trim(),
              ...(isSeller ? { es_vendedor: true } : {}),
            },
          },
        });
        if (error) throw error;

        if (!data.session) {
          // Supabase pide confirmación por email antes de dar sesión. La fila de
          // `usuario` (con tipo='V' si era vendedor) ya la creó el trigger
          // `handle_new_user`; al confirmar el link lo manda a cargar el comercio.
          setInfoMsg(
            isSeller
              ? '¡Listo! Te enviamos un email para confirmar tu cuenta. Al confirmar, te vamos a pedir los datos de tu comercio.'
              : '¡Listo! Te enviamos un email para confirmar tu cuenta antes de poder ingresar.',
          );
          setLoading(false);
          return;
        }

        if (data.user) {
          await ensureUsuario(data.user.id);
        }

        // Vendedor sin comercio todavía: al dashboard no puede entrar
        // (`getOwnSeller` devuelve null), así que va directo a cargarlo.
        if (isSeller) {
          const { data: comercio } = await supabase
            .from('comercio')
            .select('id')
            .eq('id_vendedor', data.user!.id)
            .limit(1)
            .maybeSingle();
          if (!comercio) {
            window.location.href = '/seller/nuevo-comercio';
            return;
          }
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
          <div className="rounded-card border border-sand-300 bg-sand-100 p-4">
            <label htmlFor="isSeller" className="flex items-center gap-2 text-sm font-medium">
              <input
                id="isSeller"
                type="checkbox"
                checked={isSeller}
                onChange={(e) => setIsSeller(e.target.checked)}
                className="rounded border-sand-300 text-brand focus:ring-brand"
              />
              Soy vendedor
            </label>
            {isSeller && (
              <p className="mt-1.5 text-xs text-ink-soft">
                Vas a poder publicar promociones. Te vamos a pedir los datos de tu comercio en el proximo paso.
              </p>
            )}
          </div>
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
