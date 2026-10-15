import { useState, useMemo } from 'react';
import { DIAS_SEMANA } from '../lib/promos';

export type DiasModo = 'todos' | 'semana' | 'fechas';

export interface DiasState {
  modo: DiasModo;
  semana: number[];
  fechas: string[];
}

const MODOS: { value: DiasModo; label: string }[] = [
  { value: 'todos', label: 'Todos los días' },
  { value: 'semana', label: 'Días de la semana' },
  { value: 'fechas', label: 'Fechas puntuales' },
];

// Letreros cortos en el orden ISO, tal como los pidió el brief: L M M J V S D.
const UNA_LETRA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const LARGO = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

const MES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Contenido del paso "Días de la promo": elige entre todos los días, días de la
 * semana (recurrentes) o fechas puntuales en un calendario.
 *
 * El modo es parte del estado del editor, que lo persiste en
 * `promo.dias_modo` / `dias_semana` / `dias_fechas` (ver
 * `normalizarDiasValidos` en `/api/seller/promos/[id]`).
 */
export default function DiasValidosPicker({
  modo,
  semana,
  fechas,
  onChange,
}: {
  modo: DiasModo;
  semana: number[];
  fechas: string[];
  onChange: (next: DiasState) => void;
}) {
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const todayISO = toISO(today);

  const [view, setView] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [preview, setPreview] = useState<string[]>([]);

  const seleccionadas = useMemo(() => new Set(fechas), [fechas]);

  const calendario = useMemo(() => {
    const first = new Date(view.year, view.month, 1);
    const startDay = first.getDay();
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
    const cells: { date: string; day: number; currentMonth: boolean; past: boolean }[] = [];

    const prevDays = new Date(view.year, view.month, 0).getDate();
    for (let i = startDay - 1; i >= 0; i--) {
      const d = new Date(view.year, view.month - 1, prevDays - i);
      cells.push({ date: toISO(d), day: prevDays - i, currentMonth: false, past: d < today });
    }
    for (let i = 1; i <= daysInMonth; i++) {
      const d = new Date(view.year, view.month, i);
      cells.push({ date: toISO(d), day: i, currentMonth: true, past: d < today });
    }
    const rest = 42 - cells.length;
    for (let i = 1; i <= rest; i++) {
      const d = new Date(view.year, view.month + 1, i);
      cells.push({ date: toISO(d), day: i, currentMonth: false, past: d < today });
    }
    return cells;
  }, [view, today]);

  function setModo(next: DiasModo) {
    onChange({ modo: next, semana: next === 'semana' ? semana : [], fechas: next === 'fechas' ? fechas : [] });
  }

  function toggleDia(value: number) {
    const next = semana.includes(value)
      ? semana.filter((d) => d !== value)
      : [...semana, value].sort((a, b) => a - b);
    onChange({ modo, semana: next, fechas });
  }

  function toggleFecha(date: string) {
    const next = seleccionadas.has(date) ? fechas.filter((f) => f !== date) : [...fechas, date].sort();
    onChange({ modo, semana, fechas: next });
  }

  function moveMonth(delta: number) {
    setView((v) => {
      const m = v.month + delta;
      return m < 0
        ? { year: v.year - 1, month: 11 }
        : m > 11
          ? { year: v.year + 1, month: 0 }
          : { year: v.year, month: m };
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        {MODOS.map((m) => (
          <button
            key={m.value}
            type="button"
            onClick={() => setModo(m.value)}
            aria-pressed={modo === m.value}
            className={`rounded-card border px-2 py-2 text-xs font-medium transition-colors ${
              modo === m.value
                ? 'border-brand bg-brand-light/40 text-brand'
                : 'border-sand-300 text-ink-soft hover:border-brand/50'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {modo === 'semana' && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap justify-center gap-1.5">
            {DIAS_SEMANA.map((d, i) => {
              const active = semana.includes(d.value);
              return (
                <button
                  key={d.value}
                  type="button"
                  title={LARGO[i]}
                  aria-label={LARGO[i]}
                  aria-pressed={active}
                  onClick={() => toggleDia(d.value)}
                  className={`grid h-9 w-9 place-items-center rounded-full border text-sm font-semibold transition-colors ${
                    active
                      ? 'border-brand bg-brand text-white'
                      : 'border-sand-300 text-ink-soft hover:border-brand/50'
                  }`}
                >
                  {UNA_LETRA[i]}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onChange({ modo, semana: DIAS_SEMANA.map((d) => d.value), fechas })}
              className="text-xs font-medium text-brand hover:underline"
            >
              Seleccionar todos
            </button>
            <button
              type="button"
              onClick={() => onChange({ modo, semana: [], fechas })}
              className="text-xs font-medium text-ink-soft hover:underline"
            >
              Ninguno
            </button>
          </div>
          {semana.length === 0 && (
            <p className="text-center text-xs text-brand-dark">
              Sin días elegidos: la promo va a valer todos los días.
            </p>
          )}
        </div>
      )}

      {modo === 'fechas' && (
        <div className="flex flex-col gap-2">
          <div className="rounded-card border border-sand-300 bg-white p-3">
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => moveMonth(-1)}
                className="rounded p-1 hover:bg-sand-200"
                aria-label="Mes anterior"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <span className="text-sm font-medium">
                {MES[view.month]} {view.year}
              </span>
              <button
                type="button"
                onClick={() => moveMonth(1)}
                className="rounded p-1 hover:bg-sand-200"
                aria-label="Mes siguiente"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs text-ink-soft">
              {UNA_LETRA.map((l, i) => (
                <div key={i} className="py-1 font-medium" title={LARGO[i]}>
                  {l}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendario.map(({ date, day, currentMonth, past }) => {
                const active = seleccionadas.has(date);
                const isPreview = preview.includes(date) && !active;
                const isToday = date === todayISO;
                return (
                  <button
                    key={date}
                    type="button"
                    disabled={past || !currentMonth}
                    onClick={() => toggleFecha(date)}
                    onMouseEnter={() => setPreview(!past && currentMonth ? [date] : [])}
                    onMouseLeave={() => setPreview([])}
                    className={`relative h-8 w-full rounded text-xs transition-colors ${
                      !currentMonth
                        ? 'text-sand-300'
                        : past
                          ? 'cursor-not-allowed text-sand-300'
                          : active
                            ? 'bg-brand font-bold text-white'
                            : isPreview
                              ? 'bg-brand-light/60 text-brand-dark'
                              : isToday
                                ? 'ring-1 ring-brand text-brand'
                                : 'hover:bg-sand-200'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          {fechas.length === 0 ? (
            <p className="text-center text-xs text-brand-dark">
              Elegí al menos una fecha: sin fechas, la promo va a valer todos los días.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {fechas.map((f) => {
                const [y, m, d] = f.split('-');
                return (
                  <span
                    key={f}
                    className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand-light/40 px-2 py-0.5 text-xs text-brand"
                  >
                    {Number(d)}/{Number(m)}
                    <button
                      type="button"
                      onClick={() => toggleFecha(f)}
                      className="font-bold leading-none hover:text-ink"
                      aria-label={`Quitar ${Number(d)}/${Number(m)}/${y}`}
                    >
                      ✕
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
