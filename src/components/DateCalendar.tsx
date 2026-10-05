import { useMemo, useState } from 'react';
import {
  DEFAULT_CATALOG,
  DURATION_DAYS,
  DURATION_LABELS,
  planTotal,
  type DateBlock,
  type Duration,
  type PriceCatalog,
} from '../lib/pricing';

const DAYS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTHS_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fromISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(date: Date, n: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

interface Props {
  blocks: DateBlock[];
  onBlocksChange: (blocks: DateBlock[]) => void;
  selectedDuration: Duration;
  onDurationChange: (d: Duration) => void;
  isPro: boolean;
  catalog: PriceCatalog | null;
  children?: React.ReactNode;
}

const DURATIONS: Duration[] = ['1d', '3d', '7d'];
const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

export default function DateCalendar({ blocks, onBlocksChange, selectedDuration, onDurationChange, isPro, catalog, children }: Props) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayISO = toISO(today);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [hoveredDates, setHoveredDates] = useState<string[]>([]);

  const allSelectedDates = useMemo(() => new Set(blocks.flatMap((b) => b.dates)), [blocks]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startDay = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const days: { date: string; day: number; isCurrentMonth: boolean; isPast: boolean }[] = [];

    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startDay - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth - 1, prevMonthDays - i);
      days.push({ date: toISO(d), day: prevMonthDays - i, isCurrentMonth: false, isPast: d < today });
    }

    for (let i = 1; i <= daysInMonth; i++) {
      const d = new Date(viewYear, viewMonth, i);
      days.push({ date: toISO(d), day: i, isCurrentMonth: true, isPast: d < today });
    }

    const remaining = 42 - days.length;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(viewYear, viewMonth + 1, i);
      days.push({ date: toISO(d), day: i, isCurrentMonth: false, isPast: d < today });
    }

    return days;
  }, [viewYear, viewMonth, today]);

  function handleDateClick(dateISO: string) {
    const date = fromISO(dateISO);
    if (date < today) return;

    const days = DURATION_DAYS[selectedDuration];
    const newDates: string[] = [];
    for (let i = 0; i < days; i++) {
      newDates.push(toISO(addDays(date, i)));
    }

    const newBlock: DateBlock = { duration: selectedDuration, startDate: dateISO, dates: newDates };

    const existingDates = new Set(blocks.flatMap((b) => b.dates));
    const hasOverlap = newDates.some((d) => existingDates.has(d));
    if (hasOverlap) return;

    onBlocksChange([...blocks, newBlock]);
  }

  function handleRemoveBlock(index: number) {
    onBlocksChange(blocks.filter((_, i) => i !== index));
  }

  function handleMouseEnter(dateISO: string) {
    const date = fromISO(dateISO);
    if (date < today) {
      setHoveredDates([]);
      return;
    }
    const days = DURATION_DAYS[selectedDuration];
    const preview: string[] = [];
    for (let i = 0; i < days; i++) {
      preview.push(toISO(addDays(date, i)));
    }
    setHoveredDates(preview);
  }

  function handleMouseLeave() {
    setHoveredDates([]);
  }

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(viewYear - 1);
    } else {
      setViewMonth(viewMonth - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(viewYear + 1);
    } else {
      setViewMonth(viewMonth + 1);
    }
  }

  const totalDays = new Set(blocks.flatMap((b) => b.dates)).size;

  return (
    <div className="border-t border-sand-300 pt-4">
      <p className="mb-2 text-sm font-medium">Elegí los días de publicación</p>

      <div className="mb-3 grid grid-cols-3 gap-2">
        {DURATIONS.map((d) => (
          <label
            key={d}
            className={`cursor-pointer rounded-card border p-2 text-center text-xs transition-colors ${
              selectedDuration === d ? 'border-brand bg-brand-light/40' : 'border-sand-300 hover:border-brand/50'
            }`}
          >
            <input
              type="radio"
              name="calendar-duration"
              className="sr-only"
              checked={selectedDuration === d}
              onChange={() => onDurationChange(d)}
            />
            <span className="block font-medium">{d === '1d' ? 'Relámpago (1 día)' : d === '3d' ? 'Fin de semana (3 días)' : 'Semanal (7 días)'}</span>
            <span className="block text-ink-soft">
              {isPro ? (
                'Gratis'
              ) : (
                <>
                  {fmt(planTotal(catalog ?? DEFAULT_CATALOG, d))}
                  <span className="block text-xs">
                    {fmt((catalog ?? DEFAULT_CATALOG).plan_daily[d])}/día
                  </span>
                </>
              )}
            </span>
            {!isPro && <span className="block text-xs font-semibold text-blue-600">$0 con Pro</span>}
          </label>
        ))}
      </div>

      {children}

      <div className="rounded-card border border-sand-300 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <button onClick={prevMonth} className="rounded p-1 hover:bg-sand-200" aria-label="Mes anterior">
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          </button>
          <span className="text-sm font-medium">{MONTHS_ES[viewMonth]} {viewYear}</span>
          <button onClick={nextMonth} className="rounded p-1 hover:bg-sand-200" aria-label="Mes siguiente">
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-soft">
          {DAYS_ES.map((d) => <div key={d} className="py-1 font-medium">{d}</div>)}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {calendarDays.map(({ date, day, isCurrentMonth, isPast }) => {
            const isSelected = allSelectedDates.has(date);
            const isHovered = hoveredDates.includes(date) && !isSelected;
            const isToday = date === todayISO;

            return (
              <button
                key={date}
                type="button"
                disabled={isPast || !isCurrentMonth}
                onClick={() => handleDateClick(date)}
                onMouseEnter={() => handleMouseEnter(date)}
                onMouseLeave={handleMouseLeave}
                className={`relative h-8 w-full rounded text-xs transition-colors ${
                  !isCurrentMonth ? 'text-sand-300' :
                  isPast ? 'cursor-not-allowed text-sand-300' :
                  isSelected ? 'bg-brand text-white font-bold' :
                  isHovered ? 'bg-brand-light/60 text-brand-dark' :
                  isToday ? 'ring-1 ring-brand text-brand' :
                  'hover:bg-sand-200'
                }`}
              >
                {day}
              </button>
            );
          })}
        </div>
      </div>

      {blocks.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <p className="text-xs font-medium text-ink-soft">Días seleccionados ({totalDays}):</p>
          {blocks.map((block, i) => (
            <div key={i} className="flex items-center justify-between rounded bg-sand-100 px-3 py-1.5 text-xs">
              <span>
                {DURATION_LABELS[block.duration]} — {block.dates.map((d) => {
                  const dt = fromISO(d);
                  return `${dt.getDate()}/${dt.getMonth() + 1}`;
                }).join(', ')}
              </span>
              <button onClick={() => handleRemoveBlock(i)} className="text-ink-soft hover:text-brand-dark" aria-label="Quitar bloque">
                <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
