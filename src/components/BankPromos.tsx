import { useState } from 'react';
import type { BankPromoData } from '../lib/bankPromos';

interface Props {
  promos: BankPromoData[];
  /** En la vista editable del comercio: link para cargar/editar las promos. */
  manageHref?: string;
}

/**
 * Sección desplegable "Promos bancarias" (mismo lenguaje que el desplegable
 * de horarios de SmartContact). Colapsada muestra solo el título y la
 * cantidad; al abrir lista cada promo con la imagen del banco/medio de pago y
 * el título. Al tocar una promo se expanden sus condiciones completas.
 */
export default function BankPromos({ promos, manageHref }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const hasPromos = promos.length > 0;

  // En el perfil público no mostramos una tarjeta vacía (igual que horarios).
  if (!hasPromos && !manageHref) return null;

  if (!hasPromos) {
    return (
      <div className="rounded-xl border border-sand-300 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand"
            aria-hidden="true"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
              <path d="M2.5 10h19" />
              <path d="M6 15h4" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <span className="text-sm font-semibold text-ink">Promos bancarias</span>
            <span className="ml-1.5 text-xs text-ink-soft">0 promos</span>
          </div>
        </div>
        <p className="mt-3 border-t border-sand-100 pt-3 text-sm text-ink-soft">
          Todavía no cargaste promos bancarias.
        </p>
        {manageHref && (
          <a
            href={manageHref}
            className="mt-3 inline-flex items-center justify-center rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
          >
            Agregar promos bancarias
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-sand-300 bg-white p-4 shadow-sm">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        className="flex w-full cursor-pointer items-center gap-2.5"
        aria-expanded={expanded}
        aria-controls="bank-promos-list"
      >
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand"
          aria-hidden="true"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
          >
            <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
            <path d="M2.5 10h19" />
            <path d="M6 15h4" />
          </svg>
        </span>
        <div className="min-w-0 flex-1 text-left">
          <span className="text-sm font-semibold text-ink">Promos bancarias</span>
          <span className="ml-1.5 text-xs text-ink-soft">
            {promos.length === 1 ? '1 promo' : `${promos.length} promos`}
          </span>
        </div>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`h-4 w-4 shrink-0 text-ink-soft/50 transition-transform duration-200 ${
            expanded ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      <div id="bank-promos-list">
        {expanded && (
          <div className="mt-3 border-t border-sand-100 pt-3">
            <ul className="space-y-2">
              {promos.map((promo) => {
                const open = openId === promo.id;
                return (
                  <li
                    key={promo.id}
                    className="overflow-hidden rounded-lg border border-sand-200 bg-white"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenId(open ? null : promo.id)}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-sand-50"
                      aria-expanded={open}
                      aria-controls={`bank-promo-${promo.id}`}
                    >
                      <span className="grid h-10 w-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-sand-200 bg-white p-1">
                        <img
                          src={promo.banco.imagen}
                          alt=""
                          className="h-full w-full object-contain"
                          loading="lazy"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold leading-snug text-ink">
                          {promo.titulo}
                        </span>
                        <span className="mt-0.5 block text-xs text-ink-soft">
                          {promo.banco.nombre}
                        </span>
                      </span>
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={`h-4 w-4 shrink-0 text-ink-soft/50 transition-transform duration-200 ${
                          open ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>

                    {open && (
                      <div
                        id={`bank-promo-${promo.id}`}
                        className="border-t border-sand-200 bg-[#FAFAF9] px-3 py-3"
                      >
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                          Condiciones
                        </p>
                        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink">
                          {promo.condiciones}
                        </p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {manageHref && (
              <a
                href={manageHref}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
              >
                Gestionar promos bancarias
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
