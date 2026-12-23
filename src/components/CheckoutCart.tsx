import { ars } from '../lib/ahorro';
import { useState, useEffect } from 'react';
import DateCalendar from './DateCalendar';
import type { DateBlock, Duration } from '../lib/pricing';
export default function CheckoutCart({ initialPromoId }: { initialPromoId?: string }) {
  const [tarifa, fee] = useState<number>();
  const [promos, list] = useState<any[]>([]),
    [blocks, set] = useState<Record<string, DateBlock[]>>({}),
    [duration, choose] = useState<Duration>('1d'),
    [err, msg] = useState(''),
    [busy, wait] = useState(false);
  useEffect(() => {
    fetch('/api/seller/promos')
      .then((r) => r.json())
      .then((x) => {
        if (x.error) return msg(x.error);
        fee(x.comision);
        list(
          x.promos
            .filter((p: any) => !p.campania?.fuente && ['DRAFT', 'FINISHED'].includes(p.estado))
            .sort((a: any, b: any) => Number(b.id === initialPromoId) - Number(a.id === initialPromoId)),
        );
      })
      .catch(() => msg('No se pudieron consultar los borradores'));
  }, []);
  const items = Object.entries(blocks)
    .filter(([_, days]) => days.length)
    .map(([promo_id, blocks]) => ({ promo_id, blocks }));
  async function publish() {
    wait(true);
    msg('');
    try {
      const res = await fetch('/api/checkout/activate-free', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      if (!res.ok) throw Error((await res.json()).error);
      location.assign('/seller/dashboard');
    } catch (e: any) {
      msg(e.message);
      wait(false);
    }
  }
  return (
    <div className="hub">
      <a href="/seller/dashboard">← Mis promociones</a>
      <h1>Programar publicaciones</h1>
      <p>
        Publicá gratis, sin mensualidad. Solo pagás la comisión vigente{' '}
        {tarifa != null && 'de ' + ars(tarifa)} por cada canje confirmado en caja.
      </p>
      {promos.map((p) => (
        <details key={p.id} open={p.id === initialPromoId} className="panel">
          <summary>
            {p.nombre} · {blocks[p.id]?.flatMap((x) => x.dates).length || 0} días
          </summary>
          <DateCalendar
            blocks={blocks[p.id] || []}
            onBlocksChange={(days) => set({ ...blocks, [p.id]: days })}
            selectedDuration={duration}
            onDurationChange={choose}
            isPro={false}
            catalog={null}
          />
        </details>
      ))}
      {err && <p role="alert">{err}</p>}
      <button className="btn-primary" disabled={busy || !items.length} onClick={publish}>
        Publicar gratis ({items.length})
      </button>
    </div>
  );
}
