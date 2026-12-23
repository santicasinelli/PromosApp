import { ars } from '../lib/ahorro';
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
  campania?: { fuente?: string; canjeable?: boolean };
  aprobada: boolean;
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
  const [tarifa, fee] = useState<number>();
  const [maxActivas, setMax] = useState(maxActivePromos(isPro));
  const [promos, setPromos] = useState<SellerPromo[]>([]);
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    fetch('/api/seller/promos')
      .then((r) => r.json())
      .then((data) => {
        fee(data.comision);
        setPromos(data.promos ?? []);
        if (data.limites) setMax(data.limites.max_activas);
      })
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

  const visible =
    tab === 'ACTIVE_PUBLISHED'
      ? promos.filter((p) => p.estado === 'PUBLISHED' || p.estado === 'ACTIVE')
      : promos.filter((p) => p.estado === tab);
  const activeCount = promos.filter((p) => p.estado === 'PUBLISHED' || p.estado === 'ACTIVE').length;

  const sinCupo = activeCount >= maxActivas;
  const hasNoPromos = promos.length === 0;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">Mis promociones</h1>
          <p className={`text-sm ${sinCupo && !isPro ? 'text-red-600' : 'text-moss'}`}>
            Publicación gratis · {activeCount}/{maxActivas} promociones activas
          </p>
          {tarifa != null && <p>Sin mensualidad · {ars(tarifa)} por canje confirmado</p>}
        </div>
        <a href={`/seller/promo/nuevo?comercio=${comercioId}`} className="btn-primary">
          + Crear promoción
        </a>
      </div>

      <div className="mb-5 inline-flex flex-wrap gap-1 rounded-3xl bg-[#eeedf0] p-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`min-h-11 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
              tab === t.key ? 'bg-action text-white' : 'text-muted hover:text-ink'
            }`}
          >
            {t.label} {t.key === 'ACTIVE_PUBLISHED' ? `(${activeCount})` : ''}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-3">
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
            <div className="empty-box">
              <img src="/promos/mascot.webp" alt="" className="h-40" />
              <h2>Creá tu primera promoción</h2>
              <span className="btn-primary">Crear promoción</span>
            </div>
          </a>
        ) : (
          <p className="text-sm text-ink-soft">
            {tab === 'DRAFT' && 'No tenés borradores. Arrancá una nueva publicación cuando quieras.'}
            {tab === 'ACTIVE_PUBLISHED' && 'No tenés promos publicadas ahora mismo.'}
            {tab === 'FINISHED' && 'Todavía no se te finalizó ninguna promo.'}
          </p>
        )
      ) : (
        <div className="grid gap-3">
          {visible.map((p) => (
            <div key={p.id} className="card flex flex-wrap items-center gap-3 p-3">
              <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-blush">
                {p.image_url && <img src={p.image_url} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-extrabold">{p.nombre}</h3>
                {p.precio != null && <p className="font-display font-bold text-brand">{fmt(p.precio)}</p>}
                {p.estado === 'PUBLISHED' && (
                  <>
                    <span className="bg-green-50 inline-block mt-0.5 rounded-full px-2 py-0.5 text-xs font-bold text-success">
                      Publicada
                    </span>
                    {p.fechas && p.fechas.length > 0 && (
                      <p className="text-xs text-ink-soft mt-0.5">
                        Días activos:{' '}
                        {p.fechas
                          .map((f) => {
                            const [y, m, d] = f.split('-').map(Number);
                            return `${d}/${m}`;
                          })
                          .join(', ')}
                      </p>
                    )}
                  </>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-3 text-sm">
                  {p.campania?.canjeable && !p.aprobada && <p>Pendiente de aprobación</p>}
                  {p.campania?.fuente ? (
                    <a href={p.campania.fuente} rel="noopener noreferrer" target="_blank">
                      Fuente de la oferta
                    </a>
                  ) : (
                    <>
                      {p.estado === 'DRAFT' && (
                        <>
                          <a
                            href={`/seller/promo/${p.id}`}
                            className="font-medium text-brand hover:underline"
                          >
                            Continuar editando
                          </a>
                          <a
                            href={`/checkout?promo=${p.id}`}
                            className="bg-action inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                          >
                            Publicar
                          </a>
                          <button
                            onClick={() => handleDelete(p.id)}
                            className="text-ink-soft hover:text-brand-dark"
                          >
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
                            className="bg-action inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                          >
                            Volver a publicar
                          </a>
                          <a
                            href={`/seller/promo/${p.id}`}
                            className="font-medium text-brand hover:underline"
                          >
                            Editar
                          </a>
                        </>
                      )}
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
