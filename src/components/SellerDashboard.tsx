import PromoCountdown from './PromoCountdown';
import { useEffect, useState } from 'react';
import { maxActivePromos } from '../lib/pricing';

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
    try {
      const res = await fetch(`/api/seller/promos/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        alert(data?.error ?? 'No se pudo borrar la publicación. Probá de nuevo.');
        return;
      }
      // Relee del servidor: si el DELETE no se confirmó, la promo vuelve a
      // aparecer en vez de "desaparecer" en falso.
      load();
    } catch {
      alert('No se pudo borrar la publicación. Comprobá tu conexión y probá de nuevo.');
    }
  }

  const visible = tab === 'ACTIVE_PUBLISHED'
    ? promos.filter((p) => p.estado === 'PUBLISHED' || p.estado === 'ACTIVE')
    : promos.filter((p) => p.estado === tab);
  const activeCount = promos.filter((p) => p.estado === 'PUBLISHED' || p.estado === 'ACTIVE').length;
  const maxActivas = maxActivePromos(isPro);
  const sinCupo = activeCount >= maxActivas;
  const hasNoPromos = promos.length === 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      {!isPro && (
        <a
          href="/seller/plan-pro"
          className="group mb-6 block overflow-hidden"
          aria-label="Plan Pro: conocé más"
        >
          <img
            src="/banners/banner_pro.webp"
            alt="Plan Pro"
            className="mx-auto h-auto w-full max-w-lg rounded-card transition-transform duration-300 group-hover:scale-[1.02]"
            loading="lazy"
          />
        </a>
      )}

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">Mis promociones</h1>
          <p className={`text-sm ${sinCupo && !isPro ? 'text-red-600' : 'text-moss'}`}>
            {isPro ? 'Plan Pro activo · ' : 'Plan Inicial · '}
            {activeCount}/{maxActivas} promos activas simultáneas
          </p>
          {sinCupo && !isPro && (
            <p className="mt-1 text-sm text-ink-soft">
              Llegaste al máximo del Plan Inicial.{' '}
              <a href="/seller/plan-pro" className="font-medium text-brand hover:underline">
                Actualizá a Plan Pro
              </a>{' '}
              para publicar más.
            </p>
          )}
        </div>
        <a href={`/seller/promo/nuevo?comercio=${comercioId}`} className="btn-primary">
          + Crear Publicación
        </a>
      </div>

      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-sand-300 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`shrink-0 whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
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
                {p.pub_fin && <div className="mt-2 max-w-48 overflow-hidden rounded-xl"><PromoCountdown end={p.pub_fin} /></div>}
                {p.estado === 'PUBLISHED' && (
                  <>
                    <span className="gradiente-pro inline-block mt-0.5 rounded-full px-2 py-0.5 text-xs font-medium text-white">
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
                <div className="mt-1 flex items-center gap-3 text-sm">
                  {p.estado === 'DRAFT' && (
                    <>
                      <a href={`/seller/promo/${p.id}`} className="font-medium text-brand hover:underline">
                        Continuar editando
                      </a>
                      <a
                        href={`/checkout?promo=${p.id}`}
                        className="gradiente-pro inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                      >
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
                  {p.estado === 'FINISHED' && (
                    <>
                      <a
                        href={`/checkout?promo=${p.id}`}
                        className="gradiente-pro inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                      >
                        Volver a publicar
                      </a>
                      <a href={`/seller/promo/${p.id}`} className="font-medium text-brand hover:underline">
                        Editar
                      </a>
                    </>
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
