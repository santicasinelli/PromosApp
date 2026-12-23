import { useEffect, useState } from 'react';
import { api } from '../lib/apiAhorro';
import { ars, type Banco } from '../lib/ahorro';
import { demo, subscribeFavorites } from '../lib/favoriteStore';
import Icon from './Icon';

type Benefit = { id: string; datos: Banco };
type Shop = { comercio: string; comercio_info: { nombre: string } };
export const demoShops = (): Shop[] => JSON.parse(sessionStorage.getItem('promos-demo-comercios') || '[]');

export default function StoreBenefits({
  id,
  name,
  promos,
  online,
}: {
  id: string;
  name: string;
  promos: string[];
  online: boolean;
}) {
  const [offers, setOffers] = useState<Benefit[]>([]);
  const [saved, setSaved] = useState(false),
    [auth, setAuth] = useState(false),
    [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    if (demo) {
      setSaved(demoShops().some((x) => x.comercio === id));
      setBusy(false);
      return;
    }
    let alive = true;
    api('bancos')
      .then((data: Benefit[]) => {
        if (alive)
          setOffers(
            data.filter(
              ({ datos: b }) =>
                (!b.comercio || b.comercio === id) &&
                (b.promo ? promos.includes(b.promo) : b.comercio === id),
            ),
          );
      })
      .catch(() => {});
    const unsubscribe = subscribeFavorites((s) => {
      if (!s.loading) {
        setAuth(s.authenticated);
        if (!s.authenticated) setBusy(false);
      }
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [id]);
  useEffect(() => {
    if (!auth) return;
    api('perfil')
      .then((d) => setSaved(d.seguidos.some((x: Shop) => x.comercio === id)))
      .catch(() => setError('No pudimos consultar tus comercios.'))
      .finally(() => setBusy(false));
  }, [auth, id]);
  async function toggle() {
    if (!demo && !auth) {
      location.assign('/login?redirect=' + encodeURIComponent(location.pathname));
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (demo) {
        const list = demoShops().filter((s) => s.comercio !== id);
        if (!saved) list.push({ comercio: id, comercio_info: { nombre: name } });
        sessionStorage.setItem('promos-demo-comercios', JSON.stringify(list));
      } else await api('seguir', { comercio: id, seguir: !saved });
      setSaved(!saved);
    } catch {
      setError('No pudimos actualizar tus comercios. Volvé a intentar.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-4 space-y-5">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          aria-pressed={saved}
          onClick={toggle}
          className={saved ? 'btn-primary' : 'btn-secondary'}
        >
          <Icon name="heart" size={18} />
          {saved ? 'Guardado' : 'Guardar comercio'}
        </button>
        {!online && (
          <a href={'/mapa?seller=' + id} className="btn-secondary">
            <Icon name="map" size={18} />
            Ver mapa
          </a>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!!offers.length && (
        <section className="card space-y-4 p-5 sm:p-7">
          <h2 className="text-[22px] font-extrabold">Beneficios bancarios</h2>
          {offers.map(({ id, datos: b }) => (
            <details key={id} className="rounded-2xl bg-cloud p-4">
              <summary className="cursor-pointer font-bold">
                {b.proveedor} ·{' '}
                <span className="text-action">
                  {b.porcentaje}% {b.tipo === 'caja' ? 'en caja' : 'de reintegro'}
                </span>
              </summary>
              <div className="mt-3 space-y-2 text-muted">
                <p>
                  {b.medio} · {b.dias.map((n) => 'Lun Mar Mié Jue Vie Sáb Dom'.split(' ')[n - 1]).join(', ')}
                </p>
                <p>
                  {b.inicio} – {b.fin} · Compra mínima de {ars(b.minimo)}{' '}
                  {b.tope > 0 && '· Tope ' + ars(b.tope)}
                </p>
                <p>{b.condiciones}</p>
                {b.promo && (
                  <a className="mr-4 font-bold text-action" href={'/oferta?id=' + b.promo}>
                    Ver promo
                  </a>
                )}
                <a className="font-bold text-action" href={b.fuente} rel="noopener noreferrer">
                  Consultar condiciones
                </a>
              </div>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
