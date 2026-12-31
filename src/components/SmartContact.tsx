import { useEffect, useState } from 'react';
import { fullAddress, type SellerAddress } from '../lib/commerceAddresses';
import styles from './SmartContact.module.css';

type Hours = Record<number, { apertura: string; cierre: string }[]>;
interface Props {
  groupedHours: Hours;
  addresses?: SellerAddress[];
}

const days = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const clock = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', weekday: 'long',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function minutes(time: string) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function getStatus(hours: Hours, date: Date) {
  const parts = Object.fromEntries(clock.formatToParts(date).map(p => [p.type, p.value]));
  const today = days.indexOf(parts.weekday);
  const now = Number(parts.hour) * 60 + Number(parts.minute);
  // Incluimos ayer para cubrir turnos que terminan después de medianoche.
  for (let offset = -1; offset <= 7; offset++) {
    const day = (today + offset + 7) % 7;
    for (const slot of hours[day + 1] ?? []) {
      const start = minutes(slot.apertura) + offset * 1440;
      let end = minutes(slot.cierre) + offset * 1440;
      if (end <= start) end += 1440;
      if (now >= end) continue;
      if (now >= start) {
        return { today, open: true, label: end - now <= 30 ? 'Cierra pronto' : 'Abierto', detail: 'Cierra a las ' + slot.cierre.slice(0, 5) };
      }
      const when = offset === 0 ? 'hoy' : offset === 1 ? 'mañana' : 'el ' + days[day];
      return { today, open: false, label: start - now <= 30 ? 'Abre pronto' : 'Cerrado', detail: 'Abre ' + when + ' a las ' + slot.apertura.slice(0, 5) };
    }
  }
}

export default function SmartContact({ groupedHours, addresses = [] }: Props) {
  const [now, setNow] = useState<Date | null>(null);
  const [panel, setPanel] = useState<'hours' | 'stores' | null>(null);
  const hasHours = Object.keys(groupedHours).length > 0;
  useEffect(() => {
    if (!hasHours) return;
    const update = () => setNow(new Date());
    update();
    const timer = setInterval(update, 30000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [hasHours]);

  const status = now && getStatus(groupedHours, now);
  return (
    <div className={styles.container}>
      <div className={styles.actions}>
        {hasHours && (
          <button type="button" aria-expanded={panel === 'hours'} aria-controls="hours-schedule"
            onClick={() => setPanel(panel === 'hours' ? null : 'hours')}>
            <img src="/perfil/reloj.svg" alt="" />
            <span>Horarios
              <small className={status?.open ? 'text-emerald-700' : 'text-ink-soft'}>
                {status?.label ?? 'Ver semana'}
              </small>
            </span>
          </button>
        )}
        {addresses.length > 0 && (
          <button type="button" aria-expanded={panel === 'stores'} aria-controls="store-list"
            onClick={() => setPanel(panel === 'stores' ? null : 'stores')}>
            <img src="/perfil/local.svg" alt="" />
            <span>{addresses.length === 1 ? 'Dirección' : 'Sucursales'}
              <small>{addresses.length === 1 ? 'Cómo llegar' : addresses.length + ' locales'}</small>
            </span>
          </button>
        )}
      </div>
      {hasHours && (
        <div hidden={panel !== 'hours'} id="hours-schedule" className={styles.details}>
          {status && <p className="mb-2 px-2 font-bold">{status.detail}</p>}
          {days.map((day, i) => (
            <div key={day} aria-current={status?.today === i ? 'date' : undefined} className={styles.day}>
              <strong className="capitalize">{day}</strong>
              <span>{groupedHours[i + 1]?.map(s => s.apertura.slice(0, 5) + ' – ' + s.cierre.slice(0, 5)).join('  /  ') || 'Cerrado'}</span>
            </div>
          ))}
        </div>
      )}
      {addresses.length > 0 && (
        <div hidden={panel !== 'stores'} id="store-list" className={styles.details}>
          {addresses.map(a => (
            <a key={a.id} href={'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(fullAddress(a) + ', Argentina')}
              target="_blank" rel="noopener noreferrer" className={styles.address}>
              <span className="min-w-0"><strong>{a.calle} {a.nro}</strong>
                <small>{a.ciudad}{a.es_principal && ' · Principal'}</small>
              </span>
              <span className="shrink-0 font-bold text-brand-dark">Cómo llegar ↗</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
