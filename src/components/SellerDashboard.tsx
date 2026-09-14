import { useEffect, useState } from 'react';

// Estados de `promo.estado` (enum `promo_estado`, ver PromosApp_base_de_datos.md §9.1).
type Estado = 'DRAFT' | 'PENDING' | 'ACTIVE' | 'FINISHED' | 'CANCELLED';

interface SellerPromo {
  id: string;
  nombre: string;
  image_url: string | null;
  precio: number | null;
  estado: Estado;
  created_at: string;
}

const TABS: { key: Estado; label: string }[] = [
  { key: 'ACTIVE', label: 'Activas' },
  { key: 'DRAFT', label: 'Borradores' },
  { key: 'FINISHED', label: 'Finalizadas' },
];

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

export default function SellerDashboard({ isPro }: { isPro: boolean }) {
  const [tab, setTab] = useState<Estado>('DRAFT');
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

  const visible = promos.filter((p) => p.estado === tab);
  const activeCount = promos.filter((p) => p.estado === 'ACTIVE').length;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">Mis promociones</h1>
          {isPro && (
            <p className="text-sm text-moss">
              Plan Pro activo · {activeCount}/10 promos activas simultáneas
            </p>
          )}
        </div>
        <a href="/seller/promo/nuevo" className="btn-primary">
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
            {t.label} {t.key === 'ACTIVE' ? `(${activeCount})` : ''}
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
        <p className="text-sm text-ink-soft">
          {tab === 'DRAFT' && 'No tenés borradores. Arrancá una nueva publicación cuando quieras.'}
          {tab === 'ACTIVE' && 'No tenés promos activas ahora mismo.'}
          {tab === 'FINISHED' && 'Todavía no se te finalizó ninguna promo.'}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {visible.map((p) => (
            <div key={p.id} className="flex gap-3 rounded-card bg-white p-3 shadow-card">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-card bg-sand-200">
                {p.image_url && <img src={p.image_url} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-medium">{p.nombre}</h3>
                {p.precio != null && <p className="font-display font-bold text-brand">{fmt(p.precio)}</p>}
                <div className="mt-1 flex gap-3 text-sm">
                  <a href={`/seller/promo/${p.id}`} className="font-medium text-brand hover:underline">
                    {p.estado === 'DRAFT' ? 'Continuar editando' : 'Editar'}
                  </a>
                  {p.estado === 'DRAFT' && (
                    <a href={`/checkout?promo=${p.id}`} className="font-medium text-moss hover:underline">
                      Publicar
                    </a>
                  )}
                  <button onClick={() => handleDelete(p.id)} className="text-ink-soft hover:text-brand-dark">
                    Borrar
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
