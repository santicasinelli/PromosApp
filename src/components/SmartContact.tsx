import { useState, useEffect, useMemo } from 'react';

type DayKey = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

interface HourSlot {
  apertura: string;
  cierre: string;
}

interface SmartContactProps {
  groupedHours: Record<number, HourSlot[]>;
  addressLine?: string | null;
  cityName?: string | null;
}

const DAY_KEYS: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const DAY_NAMES_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function parseTime(t: string): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(t.trim());
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return h * 60 + min;
}

function stripSeconds(t: string): string {
  return t.replace(/:\d{2}$/, '');
}

function formatMinutes(total: number): string {
  const norm = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${h}:${m.toString().padStart(2, '0')}`;
}

function getTodayIndex(): number {
  const d = new Date().getDay();
  return d === 0 ? 6 : d - 1; // Convert: 0=Sun -> 6, 1=Mon -> 0, etc.
}

function getNowMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

type StatusKind = 'open' | 'closingSoon' | 'closed' | 'opensSoon';

interface StatusResult {
  kind: StatusKind;
  label: string;
  detail: string;
  color: string;
  dotColor: string;
}

function calculateStatus(
  groupedHours: Record<number, HourSlot[]>,
  dayIdx: number,
  nowMin: number
): StatusResult {
  const dayNum = dayIdx + 1; // DB: 1=Mon..7=Sun, our dayIdx: 0=Mon..6=Sun
  const slots = groupedHours[dayNum];

  if (!slots || slots.length === 0) {
    return { kind: 'closed', label: 'Cerrado', detail: 'Hoy no abre', color: 'text-red-600', dotColor: 'bg-red-500' };
  }

  for (const slot of slots) {
    const open = parseTime(slot.apertura);
    const close = parseTime(slot.cierre);
    if (open === null || close === null) continue;

    if (close > open) {
      // Same-day period
      if (nowMin >= open && nowMin < close) {
        const minsLeft = close - nowMin;
        if (minsLeft <= 30) {
          return { kind: 'closingSoon', label: 'Cierra pronto', detail: `en ${minsLeft} min`, color: 'text-amber-600', dotColor: 'bg-amber-500' };
        }
        return { kind: 'open', label: 'Abierto', detail: `cierra a ${formatMinutes(close)}`, color: 'text-emerald-600', dotColor: 'bg-emerald-500' };
      }
    } else {
      // Overnight period (starts today, ends tomorrow)
      if (nowMin >= open) {
        return { kind: 'open', label: 'Abierto', detail: `cierra a ${formatMinutes(close)}`, color: 'text-emerald-600', dotColor: 'bg-emerald-500' };
      }
    }
  }

  // Find next opening
  for (let offset = 0; offset <= 7; offset++) {
    const checkDay = ((dayIdx + offset) % 7);
    const checkDayNum = checkDay + 1;
    const checkSlots = groupedHours[checkDayNum];
    if (!checkSlots) continue;

    for (const slot of checkSlots) {
      const open = parseTime(slot.apertura);
      if (open === null) continue;

      const absolute = offset * 1440 + open;
      const todayAbsolute = dayIdx * 1440 + nowMin;

      if (absolute > todayAbsolute) {
        const minsToOpen = absolute - todayAbsolute;
        if (offset === 0 || (offset === 1 && minsToOpen < 60)) {
          return { kind: 'opensSoon', label: 'Abre pronto', detail: `a las ${formatMinutes(open)}`, color: 'text-amber-600', dotColor: 'bg-amber-500' };
        }
        const when = offset === 0 ? 'hoy' : offset === 1 ? 'mañana' : DAY_NAMES_SHORT[checkDay];
        return { kind: 'closed', label: 'Cerrado', detail: `abre ${when} a las ${formatMinutes(open)}`, color: 'text-red-600', dotColor: 'bg-red-500' };
      }
    }
  }

  return { kind: 'closed', label: 'Cerrado', detail: '', color: 'text-red-600', dotColor: 'bg-red-500' };
}

function getTodayHours(groupedHours: Record<number, HourSlot[]>, dayIdx: number): string | null {
  const dayNum = dayIdx + 1;
  const slots = groupedHours[dayNum];
  if (!slots || slots.length === 0) return null;
  return slots.map(s => `${stripSeconds(s.apertura)}–${stripSeconds(s.cierre)}`).join(' / ');
}

function getDayLabel(dayNum: number): string {
  const labels: Record<number, string> = { 1: 'Lun', 2: 'Mar', 3: 'Mié', 4: 'Jue', 5: 'Vie', 6: 'Sáb', 7: 'Dom' };
  return labels[dayNum] ?? '';
}

function formatHoursForDay(slots: HourSlot[]): string {
  return slots.map(s => `${stripSeconds(s.apertura)}–${stripSeconds(s.cierre)}`).join(' / ');
}

export default function SmartContact({
  groupedHours,
  addressLine,
  cityName,
}: SmartContactProps) {
  const [tick, setTick] = useState(0);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const dayIdx = useMemo(() => getTodayIndex(), []);
  const nowMin = useMemo(() => getNowMinutes(), [tick]);
  const status = useMemo(() => calculateStatus(groupedHours, dayIdx, nowMin), [groupedHours, dayIdx, nowMin]);
  const todayHours = useMemo(() => getTodayHours(groupedHours, dayIdx), [groupedHours, dayIdx]);

  const hasHours = Object.keys(groupedHours).length > 0;

  const mapUrl = addressLine && cityName
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${addressLine}, ${cityName}`)}`
    : null;

  return (
    <div className="rounded-xl border border-sand-200 bg-white p-4">
      {/* Status row with chevron */}
      <button
        type="button"
        onClick={() => hasHours && setExpanded(!expanded)}
        className={`flex w-full items-center gap-2.5 ${hasHours ? 'cursor-pointer' : 'cursor-default'}`}
        aria-expanded={hasHours ? expanded : undefined}
        aria-controls="hours-schedule"
      >
        <span className="relative flex h-2.5 w-2.5 shrink-0">
          <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${status.dotColor} opacity-75`} />
          <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${status.dotColor}`} />
        </span>
        <div className="min-w-0 flex-1 text-left">
          <span className={`text-sm font-semibold ${status.color}`}>{status.label}</span>
          {status.detail && (
            <span className="ml-1.5 text-xs text-ink-soft">{status.detail}</span>
          )}
        </div>
        {todayHours && (
          <span className="shrink-0 text-xs text-ink-soft">
            {todayHours}
          </span>
        )}
        {hasHours && (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`h-4 w-4 shrink-0 text-ink-soft/50 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        )}
      </button>

      {/* Expandable hours schedule */}
      {hasHours && (
        <div
          id="hours-schedule"
          className={`grid transition-[grid-template-rows] duration-200 ease-out ${expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
          aria-hidden={!expanded}
        >
          <div className="overflow-hidden">
            <div className="mt-3 space-y-1.5 border-t border-sand-100 pt-3">
              {[1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
                const slots = groupedHours[dayNum];
                const isToday = dayNum === dayIdx + 1;
                return (
                  <div
                    key={dayNum}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${isToday ? 'bg-brand/5 font-medium text-brand' : 'text-ink-soft'}`}
                  >
                    <span className={isToday ? 'font-semibold' : ''}>{getDayLabel(dayNum)}</span>
                    <span>{slots ? formatHoursForDay(slots) : '—'}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Divider */}
      {mapUrl && (
        <div className="my-3 border-t border-sand-200" />
      )}

      {/* Directions link */}
      {mapUrl && (
        <a
          href={mapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-sand-100 px-3 py-2 text-sm font-medium text-ink-soft transition-colors hover:bg-sand-200"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-4 w-4 shrink-0">
            <path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11Z" /><circle cx="12" cy="10" r="2.5" />
          </svg>
          Cómo llegar
        </a>
      )}
    </div>
  );
}
