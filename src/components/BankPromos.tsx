import { useState } from 'react';
import type { BankPromoData } from '../lib/bankPromos';
import { bankLogo } from '../lib/bankLogo';
import styles from './BankPromos.module.css';

interface Props {
  promos: BankPromoData[];
  manageHref?: string;
}

// Los títulos y las condiciones son texto libre. Solo separamos beneficios
// explícitos y conservamos todos los calificadores de la oferta.
function summarize(promo: BankPromoData) {
  const { titulo, condiciones, banco } = promo;
  const discount = titulo.match(/^(\d+(?:[.,]\d+)?\s*%)\s+(?:de descuento|off)\b\s*(.*)$/i);
  const installments = titulo.match(/^(?:(Plan [\w]+):\s*)?(\d+)\s+cuotas sin inter[eé]s\b\s*(.*)$/i);
  const remaining = discount?.[2] ?? installments?.[3] ?? titulo;
  const extra = remaining.toLowerCase() === 'con ' + banco.nombre.toLowerCase() ? '' : remaining;
  const days = condiciones.trim().split(/[.\n]/)[0].trim();
  const schedule = /^(?:todos los días|(?:todos los |de )?(?:lunes|martes|miércoles|jueves|viernes|sábado|domingo)[\p{L} ,]*)$/iu.test(days)
    && days.length <= 48 ? days : '';
  return {
    amount: discount?.[1] ?? installments?.[2],
    label: discount ? 'OFF' : 'cuotas sin interés',
    extra: [installments?.[1], extra].filter(Boolean).join(' · '),
    schedule,
  };
}

function Conditions({ text }: { text: string }) {
  const terms = text.match(/\bbases y condiciones:\s*(https:\/\/\S+)\s*$/i);
  if (!terms) return <p className="mt-1 whitespace-pre-line">{text}</p>;
  return (
    <>
      <p className="mt-1 whitespace-pre-line">{text.slice(0, terms.index).trimEnd()}</p>
      <a className="mt-2 inline-block font-bold text-brand-dark underline underline-offset-4"
        href={terms[1]} target="_blank" rel="noopener noreferrer">
        Bases y condiciones ↗
      </a>
    </>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      className={open ? 'rotate-180 motion-safe:transition-transform' : 'motion-safe:transition-transform'}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export default function BankPromos({ promos, manageHref }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  if (!promos.length && !manageHref) return null;

  const banks = [...new Map(promos.map(p => [p.banco.id, p.banco])).values()];
  const heading = (
    <>
      <span className={styles.copy}>
        <span className={styles.title}>Promos bancarias</span>
        {promos.length > 0 && (
          <span className={styles.summary}>
            <span className={styles.logos} aria-hidden="true">
              {banks.slice(0, 4).map(bank => <img key={bank.id} src={bankLogo(bank.imagen)} alt="" />)}
            </span>
            {expanded ? 'Ocultar' : promos.length === 1 ? 'Ver 1 promo' : `Ver ${promos.length} promos`}
          </span>
        )}
      </span>
      <span className={styles.art} aria-hidden="true">
        <img src="/elementos3d/credit-card.png" alt="" />
        <span>✦</span><span>✦</span>
      </span>
    </>
  );

  return (
    <section aria-label="Promos bancarias" className={styles.panel}>
      {promos.length ? (
        <button type="button" className={styles.banner} aria-expanded={expanded}
          aria-controls="bank-promos-list" onClick={() => setExpanded(!expanded)}>
          {heading}
          <span className={styles.toggle}><Chevron open={expanded} /></span>
        </button>
      ) : (
        <div className={styles.banner}>{heading}</div>
      )}

      <div id="bank-promos-list" hidden={!expanded || !promos.length}>
        <ul className={styles.list}>
          {promos.map(promo => {
            const open = openId === promo.id;
            const { amount, label, extra, schedule } = summarize(promo);
            const id = 'bank-promo-' + promo.id;
            return (
              <li className={styles.ticket} key={promo.id}>
                <button type="button" className={styles.row} onClick={() => setOpenId(open ? null : promo.id)}
                  aria-expanded={open} aria-controls={id}>
                  {amount && (
                    <span className={styles.benefit}>
                      <strong>{amount}</strong>
                      <span>{label}</span>
                    </span>
                  )}
                  <img src={bankLogo(promo.banco.imagen)} alt="" className={styles.logo} loading="lazy" />
                  <span className={styles.info}>
                    <strong>{promo.banco.nombre}</strong>
                    {extra && <span className={styles.extra}>{extra}</span>}
                    {schedule && <span className={styles.days}>{schedule}</span>}
                  </span>
                  <span className={styles.arrow}><Chevron open={open} /></span>
                </button>
                <div id={id} hidden={!open} className={styles.conditions}>
                  <p className="font-bold text-ink">{promo.titulo}</p>
                  <Conditions text={promo.condiciones} />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      {manageHref && (
        <a href={manageHref} className="block bg-white px-4 py-3 text-center text-sm font-semibold text-brand hover:underline">
          {promos.length ? 'Gestionar promos bancarias' : 'Agregar promos bancarias'}
        </a>
      )}
    </section>
  );
}
