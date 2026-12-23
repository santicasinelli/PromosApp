import Icon from './Icon';
type Row = { id: string; nombre: string; metricas: { Vistas: number } };
export default function Performance({ items }: { items: Row[] }) {
  const sorted = [...items].sort((a, b) => b.metricas.Vistas - a.metricas.Vistas).slice(0, 8);
  const max = sorted[0]?.metricas.Vistas || 1;
  if (!sorted.length) return null;
  return (
    <section className="card space-y-4 p-5 sm:p-7">
      <div>
        <h2 className="flex items-center gap-2 text-[22px] font-extrabold">
          <Icon name="chart" />
          Rendimiento
        </h2>
        <p className="text-muted">Vistas por promoción</p>
      </div>
      {sorted.map((p) => (
        <div key={p.id}>
          <div className="mb-1 flex justify-between gap-3">
            <span>{p.nombre}</span>
            <b>{p.metricas.Vistas}</b>
          </div>
          <div className="h-2 rounded-full bg-cloud">
            <div
              className="h-full rounded-full bg-promos"
              style={{ width: (p.metricas.Vistas / max) * 100 + '%' }}
            />
          </div>
        </div>
      ))}
    </section>
  );
}
