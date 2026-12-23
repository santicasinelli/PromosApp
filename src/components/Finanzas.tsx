import { useEffect, useState } from 'react';
import { api } from '../lib/apiAhorro';
import { ars } from '../lib/ahorro';
export default function Finanzas({
  admin = false,
  sucursales = [],
}: {
  admin?: boolean;
  sucursales?: any[];
}) {
  const [d, set] = useState<any>(),
    [err, msg] = useState(''),
    [busy, wait] = useState(false),
    [desde, page] = useState(0),
    [cobradas, paid] = useState(false);
  async function load(action?: string, b?: any) {
    wait(true);
    msg('');
    try {
      if (action) await api(action, b);
      set(await api('finanzas', { admin, desde, cobradas }));
      if (action) msg('Cambio registrado');
    } catch (e: any) {
      msg(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    load();
  }, [desde, cobradas]);
  if (!d) return <p>{err || 'Consultando comisiones…'}</p>;
  const sum = (k: string) => ars(d.saldos.reduce((n: number, x: any) => n + Number(x[k]), 0));
  return (
    <fieldset className="panel" disabled={busy}>
      <h2>Comisiones y liquidaciones</h2>
      <div className="metricas">
        <div>
          Pendientes<strong>{sum('pendiente')}</strong>
        </div>
        <div>
          Cobradas<strong>{sum('cobrado')}</strong>
        </div>
        <div>
          Por canje<strong>{ars(d.config.comision)}</strong>
        </div>
      </div>
      {err && <p role="status">{err}</p>}
      {admin && (
        <details>
          <summary>Tarifa para próximos canjes</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              load('tarifa', { monto: Number(new FormData(e.currentTarget).get('monto')) });
            }}
          >
            <label>
              Nueva comisión en pesos
              <input
                name="monto"
                type="number"
                min="0"
                step=".01"
                required
                defaultValue={d.config.comision}
              />
            </label>
            <button className="btn-primary">Actualizar tarifa</button>
          </form>
        </details>
      )}
      <div className="fila">
        {['Pendientes', 'Cobradas'].map((l, i) => (
          <button
            key={l}
            className={cobradas === !!i ? 'btn-primary' : 'btn-secondary'}
            onClick={() => {
              paid(!!i);
              page(0);
            }}
          >
            {l}
          </button>
        ))}
      </div>
      {!d.count && <p>Sin movimientos en esta sección.</p>}
      {d.data.map((x: any) => (
        <details key={x.id}>
          <summary>
            {x.canje.local} · {new Date(x.fecha).toLocaleDateString('es-AR')} · {ars(x.monto)}
          </summary>
          <p>
            Canje {x.id} · Venta neta {ars(x.canje.total)}
          </p>
          <p>Sucursal {x.canje.sucursal || 'Casa central'}</p>
          {x.cobrada ? (
            <p>
              Liquidado el {new Date(x.cobrada).toLocaleString('es-AR')} · {x.referencia}
            </p>
          ) : (
            admin && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  load('liquidar', {
                    id: x.id,
                    monto: Number(x.monto),
                    referencia: new FormData(e.currentTarget).get('ref'),
                  });
                }}
              >
                <label>
                  Referencia del pago recibido
                  <input required name="ref" maxLength={140} />
                </label>
                <button className="btn-primary">Registrar cobro de {ars(x.monto)}</button>
              </form>
            )
          )}
        </details>
      ))}
      {desde > 0 && <button onClick={() => page(desde - 20)}>← Anterior</button>}{' '}
      {desde + 20 < d.count && <button onClick={() => page(desde + 20)}>Siguiente →</button>}
      {!admin && (
        <details>
          <summary>Empleados y permisos de caja</summary>
          {d.empleados.map((x: any) => (
            <p key={x.sucursal + x.usuario}>
              {x.local.direccion} · {x.usuario}{' '}
              <button
                className="btn-secondary"
                onClick={() => load('baja', { id: x.sucursal, usuario: x.usuario })}
              >
                Revocar
              </button>
            </p>
          ))}
          {sucursales.length ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                load('alta', Object.fromEntries(new FormData(e.currentTarget)));
              }}
            >
              <label>
                Sucursal
                <select name="id">
                  {sucursales.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.direccion}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                ID de la cuenta del empleado
                <input name="usuario" required placeholder="UUID de Mi perfil" />
              </label>
              <button className="btn-primary">Autorizar en esta sucursal</button>
            </form>
          ) : (
            <p>Agregá una sucursal para autorizar empleados.</p>
          )}
        </details>
      )}
    </fieldset>
  );
}
