import { useEffect } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Página a la que volver después de autenticarse. */
  redirectTo: string;
}

/**
 * Vista que incentiva a iniciar sesión cuando alguien toca el corazón de
 * favoritas sin estar autenticado. En vez de mandar directo a /login (que es
 * un corte seco), primero se explica por qué hace falta una cuenta y ahí sí
 * se ofrece entrar o crear una, para volver al mismo lugar con `redirect`.
 */
export default function LoginPromptModal({ open, onClose, redirectTo }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const loginHref = `/login?redirect=${encodeURIComponent(redirectTo)}`;
  const registerHref = `/register?redirect=${encodeURIComponent(redirectTo)}`;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-prompt-title"
      onClick={onClose}
    >
      <div className="card w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-red-600/10 text-red-600">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
          </svg>
        </div>

        <h2 id="login-prompt-title" className="mt-4 text-center text-xl font-semibold">
          Guardá tus favoritas
        </h2>
        <p className="mt-1.5 text-center text-sm text-ink-soft">
          Iniciá sesión para guardar las promos que te gustan y tenerlas siempre a mano.
        </p>

        <div className="mt-5 flex flex-col gap-2">
          <a href={loginHref} className="btn-primary w-full">
            Iniciar sesión
          </a>
          <a href={registerHref} className="btn-secondary w-full">
            Crear cuenta
          </a>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full text-center text-sm font-medium text-ink-soft transition-colors hover:text-brand"
        >
          Seguir mirando
        </button>
      </div>
    </div>
  );
}