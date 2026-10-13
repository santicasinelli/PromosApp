import { useState } from 'react';

interface Props {
  isPro: boolean;
}

/**
 * `stroke="currentColor"` no puede tomar un gradiente, así que los checks usan
 * este `defs` compartido. Los `stop` llevan la clase que anima su color en el
 * mismo ciclo que el resto del gradiente (ver `styles/global.css`).
 */
const CHECK_ICON = (
  <svg aria-hidden className="h-0 w-0" focusable="false">
    <defs>
      <linearGradient id="gradiente-pro" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop className="gradiente-pro-stop" offset="0%" stopColor="#22d3ee" />
        <stop className="gradiente-pro-stop" offset="100%" stopColor="#2563eb" />
      </linearGradient>
    </defs>
  </svg>
);

export default function PlanProContent({ isPro }: Props) {
  const [loading, setLoading] = useState(false);

  const handleUpgrade = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/checkout/create-preference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'subscription' }),
      });
      const data = await response.json();
      if (data.init_point) {
        window.location.href = data.init_point;
      } else {
        alert(data.error || 'Error al iniciar el pago de Plan Pro');
        setLoading(false);
      }
    } catch (err) {
      alert('Error al procesar la solicitud');
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      {CHECK_ICON}
      <div className="mb-5">
        <a href="/seller/dashboard" className="inline-flex items-center gap-1 text-sm text-ink-soft hover:text-brand-dark">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Volver
        </a>
      </div>

      <div className="mb-10 text-center">
        <h1 className="gradiente-pro-texto mb-3 text-3xl font-bold">
          Plan Pro para tu comercio
        </h1>
        <p className="text-base text-gray-600">
          Llevá tu negocio al siguiente nivel con herramientas avanzadas
        </p>
      </div>

      {isPro ? (
        <div className="rounded-3xl border border-green-200 bg-green-50 p-7 text-center">
          <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-green-100">
            <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="mb-2 text-xl font-bold text-green-900">¡Ya tenés Plan Pro!</h2>
          <p className="text-green-700 mb-6">Estás aprovechando todos los beneficios del plan.</p>
          <a href="/seller/dashboard" className="btn-primary inline-block">
            Ir al dashboard
          </a>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="flex flex-col rounded-3xl border-2 border-gray-200 bg-white p-7 shadow-lg">
            <h2 className="mb-1.5 text-xl font-bold text-gray-900">Plan Inicial</h2>
            <div className="mb-6 text-3xl font-bold text-gray-900">
              $0<span className="text-base font-normal text-gray-600">/mes</span>
            </div>
            <ul className="mb-8 flex-1 space-y-4">
              <li className="flex items-start">
                <svg className="mr-1.5 mt-[3px] h-4 w-4 shrink-0 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                <span className="text-[13px] leading-snug text-gray-500">Promociones sin costo</span>
              </li>
              <li className="flex items-start">
                <svg className="mr-1.5 mt-[3px] h-4 w-4 shrink-0 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span className="text-[13px] leading-snug text-gray-700">10 promociones activas simultáneas</span>
              </li>
              <li className="flex items-start">
                <svg className="mr-1.5 mt-[3px] h-4 w-4 shrink-0 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span className="text-[13px] leading-snug text-gray-700"><strong>Promociones destacadas</strong> en la home</span>
              </li>
              <li className="flex items-start">
                <svg className="mr-1.5 mt-[3px] h-4 w-4 shrink-0 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span className="text-[13px] leading-snug text-gray-700"><strong>Publicación en Instagram</strong> automática</span>
              </li>
            </ul>
            <button disabled className="w-full rounded-2xl bg-gray-100 px-4 py-2.5 text-sm font-medium text-gray-500">
              Plan actual
            </button>
          </div>

          {/* El borde es el gradiente: div de fondo con el gradiente y adentro la
              tarjeta blanca, separated por 3px de padding. */}
          <div className="gradiente-pro rounded-3xl p-[3px] shadow-2xl">
            <div className="relative flex flex-col rounded-[21px] bg-white p-7">
              <div className="gradiente-pro absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-3.5 py-0.5 text-xs font-semibold text-white">
                RECOMENDADO
              </div>
              <h2 className="mb-1.5 text-xl font-bold text-gray-900">Plan Pro</h2>
              <div className="gradiente-pro-texto mb-6 text-3xl font-bold">
                $24.999<span className="text-base font-normal text-gray-600">/mes</span>
              </div>
            <ul className="mb-8 flex-1 space-y-4">
                <li className="flex items-start">
                  <svg className="gradiente-pro-trazo mr-1.5 mt-[3px] h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[13px] leading-snug text-gray-700">Promociones sin costo</span>
                </li>
                <li className="flex items-start">
                  <svg className="gradiente-pro-trazo mr-1.5 mt-[3px] h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[13px] leading-snug text-gray-700"><strong>10 promociones</strong> activas simultáneas</span>
                </li>
                <li className="flex items-start">
                  <svg className="gradiente-pro-trazo mr-1.5 mt-[3px] h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[13px] leading-snug text-gray-700"><strong>Soporte prioritario</strong></span>
                </li>
                <li className="flex items-start">
                  <svg className="gradiente-pro-trazo mr-1.5 mt-[3px] h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[13px] leading-snug text-gray-700"><strong>Promociones destacadas</strong> en la home</span>
                </li>
                <li className="flex items-start">
                  <svg className="gradiente-pro-trazo mr-1.5 mt-[3px] h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[13px] leading-snug text-gray-700"><strong>Publicación en Instagram</strong> automática</span>
                </li>
              </ul>
              <button
                onClick={handleUpgrade}
                disabled={loading}
                className="gradiente-pro w-full rounded-2xl px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {loading ? 'Procesando...' : 'Mejorar a Plan Pro'}
              </button>
            </div>
          </div>
        </div>
      )}

      </div>
  );
}
