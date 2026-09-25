import { useEffect, useState } from 'react';

// Estados de `promo.estado` (enum `promo_estado`, ver PromosApp_base_de_datos.md §9.1).
type Estado = 'DRAFT' | 'PENDING' | 'ACTIVE' | 'PUBLISHED' | 'FINISHED' | 'CANCELLED';

interface SellerPromo {
  id: string;
  nombre: string;
  image_url: string | null;
  precio: number | null;
  estado: Estado;
  created_at: string;
  fechas: string[] | null;
  pub_inicio: string | null;
  pub_fin: string | null;
}

const TABS: { key: Estado | 'ACTIVE_PUBLISHED'; label: string }[] = [
  { key: 'ACTIVE_PUBLISHED', label: 'Publicadas' },
  { key: 'DRAFT', label: 'Borradores' },
  { key: 'FINISHED', label: 'Finalizadas' },
];

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

interface Props {
  isPro: boolean;
  comercioId: string;
  onboardingComplete: boolean;
}

export default function SellerDashboard({ isPro, comercioId, onboardingComplete }: Props) {
  const [tab, setTab] = useState<Estado | 'ACTIVE_PUBLISHED'>('DRAFT');
  const [promos, setPromos] = useState<SellerPromo[]>([]);
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    fetch('/api/seller/promos')
      .then((r) => r.json())
      .then((data) => setPromos(data.promos ?? []))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function handleDelete(id: string) {
    if (!confirm('¿Borrar esta publicación? No se puede deshacer.')) return;
    await fetch(`/api/seller/promos/${id}`, { method: 'DELETE' });
    setPromos((prev) => prev.filter((p) => p.id !== id));
  }

  const visible = tab === 'ACTIVE_PUBLISHED'
    ? promos.filter((p) => p.estado === 'PUBLISHED' || p.estado === 'ACTIVE')
    : promos.filter((p) => p.estado === tab);
  const activeCount = promos.filter((p) => p.estado === 'PUBLISHED' || p.estado === 'ACTIVE').length;
  const hasNoPromos = promos.length === 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <style>{`
        @keyframes bannerFloat { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-10px) } }
      `}</style>
      {!onboardingComplete && (
        <div className="mb-6 rounded-lg bg-amber-50 border border-amber-200 p-4 flex items-center justify-between">
          <div>
            <h3 className="font-medium text-amber-900">Tu perfil de comercio está incompleto</h3>
            <p className="text-sm text-amber-700 mt-1">Completá la información para que tus clientes te encuentren más fácil.</p>
          </div>
          <a href="/seller/onboarding" className="btn-primary shrink-0 ml-4">Completar</a>
        </div>
      )}

      {!isPro && (
        <div className="relative mb-6 overflow-hidden rounded-card bg-blue-600 p-3 pr-24 text-white shadow-card">
          {[
            { left: '-right-3', top: '-top-5', w: 'w-16', rot: '-rotate-12', d: '0s' },
            { left: 'right-10', top: 'top-2', w: 'w-10', rot: 'rotate-6', d: '0.6s' },
            { left: '-left-2', top: '-top-3', w: 'w-12', rot: 'rotate-12', d: '1.2s' },
            { left: '-left-5', top: 'bottom-4', w: 'w-10', rot: '-rotate-6', d: '0.9s' },
            { left: 'left-1/4', top: '-top-1', w: 'w-9', rot: 'rotate-3', d: '1.8s' },
            { left: 'right-1/4', top: '-top-2', w: 'w-8', rot: '-rotate-3', d: '0.3s' },
            { left: 'right-2', top: 'bottom-2', w: 'w-11', rot: 'rotate-6', d: '1.5s' },
            { left: 'left-1/3', top: '-bottom-2', w: 'w-8', rot: '-rotate-12', d: '0.1s' },
            { left: '-right-1', top: 'right-1/3', w: 'w-9', rot: 'rotate-12', d: '2.1s' },
          ].map((f, i) => (
            <img
              key={i}
              src="/elementos3d/Iconly-3d-export-Flash-.png"
              alt=""
              className={`pointer-events-none absolute ${f.left} ${f.top} ${f.w} ${f.rot} drop-shadow-[0_0_14px_rgba(255,215,0,0.5)]`}
              style={{ animation: `bannerFloat ${5 + (i % 3)}s ease-in-out infinite ${f.d}` }}
            />
          ))}
          <div className="relative flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="mb-1 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-yellow-100 to-amber-300 bg-clip-text text-lg font-black uppercase tracking-[0.18em] text-transparent drop-shadow-[0_0_12px_rgba(255,215,0,0.55)]">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                  <path d="m12 0 3.09 7.12L23 8.18l-5.75 5.06L18.84 21 12 17.02 5.16 21l1.59-7.76L1 8.18l7.91-1.06L12 0Z" />
                </svg>
                Plan Pro
              </div>
              <h3 className="font-display text-lg font-bold text-white">Potenciá tu comercio</h3>
              <p className="text-sm text-white/85">Promociones destacadas, analytics avanzados y más visibilidad.</p>
            </div>
            <a href="/seller/plan-pro" className="btn-secondary shrink-0 gap-2 font-semibold">
              Conocer más
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </a>
          </div>
        </div>
      )}

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">Mis promociones</h1>
          {isPro && (
            <p className="text-sm text-moss">
              Plan Pro activo · {activeCount}/10 promos activas simultáneas
            </p>
          )}
        </div>
        <a href={`/seller/promo/nuevo?comercio=${comercioId}`} className="btn-primary">
          + Crear Publicación
        </a>
      </div>

      <div className="mb-5 flex gap-1 border-b border-sand-300">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.key ? 'border-brand text-brand' : 'border-transparent text-ink-soft hover:text-ink'
            }`}
          >
            {t.label} {t.key === 'ACTIVE_PUBLISHED' ? `(${activeCount})` : ''}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-card bg-sand-200" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        hasNoPromos && onboardingComplete ? (
          <a
            href={`/seller/promo/nuevo?comercio=${comercioId}`}
            className="mx-auto block max-w-md overflow-hidden rounded-card shadow-card transition-transform hover:scale-[1.02]"
          >
            <img src="/banners/primerapromocion.webp" alt="Creá tu primera promoción" className="w-full" />
          </a>
        ) : (
          <p className="text-sm text-ink-soft">
            {tab === 'DRAFT' && 'No tenés borradores. Arrancá una nueva publicación cuando quieras.'}
            {tab === 'ACTIVE_PUBLISHED' && 'No tenés promos publicadas ahora mismo.'}
            {tab === 'FINISHED' && 'Todavía no se te finalizó ninguna promo.'}
          </p>
        )
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {visible.map((p) => (
            <div key={p.id} className="flex gap-3 rounded-card border border-sand-300 bg-white p-3 shadow-card">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-card bg-sand-200">
                {p.image_url && <img src={p.image_url} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-medium">{p.nombre}</h3>
                {p.precio != null && <p className="font-display font-bold text-brand">{fmt(p.precio)}</p>}
                {p.estado === 'PUBLISHED' && (
                  <>
                    <span className="inline-block mt-0.5 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                      Publicada
                    </span>
                    {p.fechas && p.fechas.length > 0 && (
                      <p className="text-xs text-ink-soft mt-0.5">
                        Días activos: {p.fechas.map((f) => {
                          const [y, m, d] = f.split('-').map(Number);
                          return `${d}/${m}`;
                        }).join(', ')}
                      </p>
                    )}
                  </>
                )}
                <div className="mt-1 flex gap-3 text-sm">
                  {p.estado === 'DRAFT' && (
                    <>
                      <a href={`/seller/promo/${p.id}`} className="font-medium text-brand hover:underline">
                        Continuar editando
                      </a>
                      <a href={`/checkout?promo=${p.id}`} className="font-medium text-moss hover:underline">
                        Publicar
                      </a>
                      <button onClick={() => handleDelete(p.id)} className="text-ink-soft hover:text-brand-dark">
                        Borrar
                      </button>
                    </>
                  )}
                  {p.estado === 'PUBLISHED' && (
                    <a href={`/seller/promo/${p.id}`} className="font-medium text-brand hover:underline">
                      Editar
                    </a>
                  )}
                  {p.estado === 'ACTIVE' && (
                    <a href={`/seller/promo/${p.id}`} className="font-medium text-brand hover:underline">
                      Editar
                    </a>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
