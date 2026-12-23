import { useEffect, useState, lazy, Suspense } from 'react';
import { ars, diaAR, medios } from '../lib/ahorro';
import { api } from '../lib/apiAhorro';
import Performance from './Performance';
import Oferta from './Oferta';
const Gestion = lazy(() => import('./Gestion'));
const Caja = lazy(() => import('./Caja'));
const fecha = (s: string) =>
  new Date(s).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });
const suma = (rows: any[], key: string) => rows.reduce((s, x) => s + Number(x[key]), 0);
export function Metricas({ valores }: { valores: Record<string, any> }) {
  return (
    <div className="metricas">
      {Object.entries(valores).map(([k, v]) => (
        <div key={k}>
          {k}
          <strong>{['Compras', 'Descuentos'].includes(k) ? ars(v) : v}</strong>
        </div>
      ))}
    </div>
  );
}
function Grafico({ datos, moneda = false }: { datos: Record<string, number>; moneda?: boolean }) {
  return (
    <>
      {Object.entries(datos).map(([k, v]) => (
        <div key={k}>
          {k} · <b>{moneda ? ars(v) : v}</b>
          <progress value={v} max={Math.max(...Object.values(datos))} />
        </div>
      ))}
    </>
  );
}
function Historial({ rows }: { rows: any[] }) {
  return (
    <>
      {!rows.length && <p>Todavía no hay operaciones.</p>}
      {rows.map((x) => (
        <details key={x.id}>
          <summary>
            {fecha(x.fecha)} · {x.local || 'Canje'} · {ars(x.ahorro)}
          </summary>
          <p>
            {x.promo ? 'Verificado · ' + x.id : 'Declarado'} {x.categoria}
          </p>
          Compra {ars(x.compra)} · Descuento {ars(x.ahorro)} · Total {ars(x.total)}
        </details>
      ))}
    </>
  );
}
export default function Plataforma({
  seccion,
  titulo,
  promo,
  auth,
}: {
  seccion: string;
  titulo: string;
  promo: string | null;
  auth: boolean;
}) {
  const [d, set] = useState<any>(),
    [err, msg] = useState(''),
    [busy, wait] = useState(false),
    [sucursales, locales] = useState<any[]>([]),
    [ciudades, ciudad] = useState<any[]>([]),
    [bancos, banco] = useState<any[]>([]);
  async function run(fn: () => Promise<void>) {
    msg('');
    wait(true);
    try {
      await fn();
    } catch (e: any) {
      msg(e.message);
    } finally {
      wait(false);
    }
  }
  async function load() {
    if (seccion === 'metricas') {
      const x = await (await fetch('/api/plataforma/sucursales')).json();
      locales(Array.isArray(x) ? x : []);
    }
    if (seccion === 'ahorro') banco(await api('bancos'));
    if (['metricas', 'pro', 'ahorro', 'bancos'].includes(seccion))
      set(await api(seccion === 'ahorro' ? 'perfil' : seccion));
  }
  useEffect(() => {
    run(load);
  }, [seccion]);
  const save = (k: string, b: any) =>
    run(async () => {
      await api(k, b);
      await load();
      msg('Guardado');
    });
  const mes = diaAR().slice(0, 7),
    actual = (x: any) => diaAR(new Date(x.fecha)).startsWith(mes);
  function vista() {
    if (seccion === 'oferta' && promo) return <Oferta promo={promo} auth={auth} deep />;
    if (seccion === 'gestion') return <Gestion />;
    if (seccion === 'caja') return <Caja />;
    if (!d)
      return err ? (
        seccion === 'pro' ? (
          <section className="hero-pro">
            <h1>Promos Pro</h1>
            <p>Beneficios exclusivos, canjes por QR y registro de tu ahorro verificado.</p>
            <p>La contratación no está disponible en este entorno.</p>
          </section>
        ) : null
      ) : (
        <p>Cargando…</p>
      );
    if (seccion === 'pro') {
      const activo = d.miembro && !d.miembro.suspendido && Date.parse(d.miembro.hasta) > Date.now();
      return (
        <>
          <section className="hero-pro">
            <h1>Promos Pro</h1>
            <p className="text-3xl font-bold">{ars(d.mensual)} por mes</p>
            <p>
              Descuentos exclusivos en comercios adheridos. Mostrá tu QR en caja y seguí tu ahorro verificado.
            </p>
            {activo && (
              <p>
                Activa hasta el {fecha(d.miembro.hasta)} ·{' '}
                {d.miembro.renovar ? 'Renovación habilitada' : 'Sin renovación'}
              </p>
            )}
            {!auth ? (
              <a className="btn-primary" href="/login?redirect=/pro">
                Ingresar
              </a>
            ) : d.canales.includes('web') ? (
              <>
                <p>Entorno de prueba · renovación manual sin débitos automáticos</p>
                <div className="fila">
                  <button
                    disabled={busy}
                    className="btn-primary"
                    onClick={() =>
                      run(async () => {
                        const x = await api('contratar', { canal: 'web', monto: d.mensual });
                        if (x.url) location.assign(x.url);
                      })
                    }
                  >
                    {activo ? 'Renovar un mes de prueba' : 'Contratar en sandbox'}
                  </button>
                  <button
                    disabled={busy}
                    className="btn-secondary"
                    onClick={() =>
                      run(async () => {
                        await api('cancelar', { canal: 'web' });
                        await load();
                        msg('Solicitud pendiente cancelada. Conservás los períodos acreditados.');
                      })
                    }
                  >
                    Cancelar solicitud pendiente
                  </button>
                </div>
              </>
            ) : (
              <p>La contratación todavía no está habilitada.</p>
            )}
          </section>
          <section className="panel">
            <h2>¿Cuándo recuperás el costo?</h2>
            <p>
              Con un beneficio del 20% necesitarías {ars(d.mensual / 0.2)} en compras elegibles al mes, si los
              topes lo permiten.
            </p>
            <a href="/ahorro">Ver mi ahorro y facturación →</a>
          </section>
          <p>Explorar, guardar y compartir ofertas públicas sigue siendo gratis.</p>
          <a href="/">Explorar ofertas</a>
        </>
      );
    }
    if (seccion === 'bancos')
      return (
        <>
          {!d.length && (
            <section className="panel">
              Todavía no hay beneficios bancarios verificados. Publicamos solo condiciones confirmadas por
              fuentes oficiales.
            </section>
          )}
          {d.map(({ id, datos: b, revision }: any) => (
            <article key={id} className="panel">
              <h2>
                {b.proveedor} · {b.porcentaje}% {b.tipo === 'caja' ? 'en caja' : 'de reintegro'}
              </h2>
              <p>
                {b.medio} · {b.categoria}
              </p>
              <p>
                {b.dias.map((i: number) => 'Lun Mar Mié Jue Vie Sáb Dom'.split(' ')[i - 1]).join(' · ')} ·{' '}
                {b.inicio} al {b.fin}
              </p>
              <p>
                Compra mínima de {ars(b.minimo)} {b.tope > 0 ? '· Tope ' + ars(b.tope) : ''}
              </p>
              <p>{b.condiciones}</p>
              {b.promo && <a href={'/oferta?id=' + b.promo}>Oferta asociada · </a>}
              <a href={b.fuente} rel="noopener noreferrer">
                Fuente oficial
              </a>{' '}
              · Revisado el {fecha(revision)}
            </article>
          ))}
          <a href="/ahorro">Elegir mis medios de pago</a>
        </>
      );
    if (seccion === 'metricas')
      return (
        <>
          <p>Las interacciones indican interés. Solo los canjes confirmados suman compras.</p>
          <Metricas valores={d.total} />
          <Performance items={d.promos}/>
          <section className="panel">
            <h2>Interacciones por día</h2>
            <Grafico datos={d.fechas.reduce((a: any, k: string) => ({ ...a, [k]: (a[k] || 0) + 1 }), {})} />
            {d.promos.map((p: any) => (
              <details key={p.id}>
                <summary>
                  {p.nombre} ·{' '}
                  {p.campania?.pro ? (p.aprobada ? 'Aprobada' : 'Pendiente de aprobación') : p.estado}
                </summary>
                <Metricas valores={p.metricas} />
              </details>
            ))}
          </section>
          <section className="panel">
            <h2>Canjes confirmados</h2>
            <Historial rows={d.canjes} />
          </section>
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              save('sucursal', {
                ciudad: f.get('ciudad'),
                direccion: f.get('direccion'),
                lat: Number(f.get('lat')),
                lon: Number(f.get('lon')),
              });
            }}
          >
            <h2>Sucursales</h2>
            {sucursales.map((x) => (
              <p key={x.id}>
                {x.direccion} ·{' '}
                <button type="button" onClick={() => save('desactivar', { id: x.id })}>
                  Desactivar
                </button>
              </p>
            ))}
            <label>
              Buscar ciudad
              <input
                onChange={(e) => {
                  const q = e.target.value;
                  if (q.length >= 2)
                    run(async () =>
                      ciudad(await (await fetch('/api/ciudades?q=' + encodeURIComponent(q))).json()),
                    );
                }}
              />
            </label>
            <label>
              Ciudad
              <select required name="ciudad">
                {ciudades.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.nombre} · {c.provincia}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Dirección
              <input name="direccion" required />
            </label>
            <div className="columnas">
              <label>
                Latitud
                <input type="number" step="any" name="lat" required />
              </label>
              <label>
                Longitud
                <input type="number" step="any" name="lon" required />
              </label>
            </div>
            <button className="btn-primary" disabled={busy}>
              Agregar sucursal
            </button>
          </form>
        </>
      );
    const rows = d.movimientos,
      mesActual = rows.filter(actual),
      pro = suma(
        mesActual.filter((x: any) => x.promo),
        'ahorro',
      ),
      costo = suma(
        d.facturas.filter((x: any) => actual(x) && x.estado === 'pagada'),
        'monto',
      );
    const a = d.ajustes;
    const edit = (key: string, v: any) => set({ ...d, ajustes: { ...a, [key]: v } });
    const opciones = (key: string, pairs: string[][]) =>
      pairs.map(([k, l]) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={a[key].includes(k)}
            onChange={(e) =>
              edit(key, e.target.checked ? [...a[key], k] : a[key].filter((v: string) => v !== k))
            }
          />
          {l}
        </label>
      ));
    return (
      <>
        <section className="hero-pro">
          <p>Ahorraste este mes</p>
          <h1>{ars(suma(mesActual, 'ahorro'))}</h1>
          <p>Acumulado histórico de {ars(suma(rows, 'ahorro'))}</p>
        </section>
        <Metricas
          valores={{
            'Pro verificado': ars(pro),
            Declarado: ars(suma(mesActual, 'ahorro') - pro),
            'Costo Pro': ars(costo),
            'Neto Pro': ars(pro - costo),
          }}
        />
        <section className="panel">
          <h2>Este mes por categoría</h2>
          <Grafico
            moneda
            datos={mesActual.reduce(
              (a: any, x: any) => ({ ...a, [x.categoria]: (a[x.categoria] || 0) + x.ahorro }),
              {},
            )}
          />
          <p>Las estimaciones de las ofertas y los guardados no suman a este total.</p>
          <h2>Historial</h2>
          <Historial rows={rows} />
        </section>
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            save('manual', {
              local: f.get('local'),
              categoria: f.get('categoria'),
              compra: Number(f.get('compra')),
              ahorro: Number(f.get('ahorro')),
            });
          }}
        >
          <h2>Registrar ahorro declarado</h2>
          <div className="columnas">
            {['local', 'categoria', 'compra', 'ahorro'].map((k, i) => (
              <label key={k}>
                {['Comercio', 'Categoría', 'Precio original', 'Ahorraste'][i]}
                <input name={k} required type={i < 2 ? 'text' : 'number'} step=".01" min="0" />
              </label>
            ))}
          </div>
          <button className="btn-primary" disabled={busy}>
            Registrar compra
          </button>
        </form>
        <section className="panel">
          <h2>Facturación de Promos Pro</h2>
          {d.facturas.map((x: any) => (
            <p key={x.id}>
              {fecha(x.fecha)} · {ars(x.monto)} · {x.estado}
            </p>
          ))}
          <a href="/pro">Gestionar membresía</a>
        </section>
        <section className="panel">
          <h2>Comercios que seguís</h2>
          {d.seguidos.map((x: any) => (
            <p key={x.comercio}>
              <a href={'/comercio/' + x.comercio}>{x.comercio_info.nombre}</a> ·{' '}
              <button onClick={() => save('seguir', { comercio: x.comercio, seguir: false })}>
                Dejar de seguir
              </button>
            </p>
          ))}
          <h2>Mis avisos</h2>
          {d.avisos.map((x: any) => (
            <p key={x.id}>
              {fecha(x.fecha)} · {x.mensaje}
            </p>
          ))}
        </section>
        <section className="panel">
          <h2>Medios de pago</h2>
          <div className="columnas">
            {opciones(
              'medios',
              Array.from(new Set<string>([...medios, ...bancos.map((x) => x.datos.medio), ...a.medios])).map(
                (k) => [k, k],
              ),
            )}
          </div>
          <h2>Alertas</h2>
          <div className="columnas">
            {opciones('tipos', [
              ['favoritos', 'Comercios seguidos'],
              ['vencen', 'Guardados por vencer'],
              ['bancos', 'Beneficios de mañana'],
              ['pro', 'Exclusivas'],
              ['productos', 'Productos favoritos'],
              ['cercanas', 'Cerca mío'],
              ['resumen', 'Resumen mensual'],
            ])}
          </div>
          {['productos', 'categorias', 'ciudad'].map((k) => (
            <label key={k}>
              {k === 'ciudad' ? 'Ciudad' : k + ' (separá con comas)'}
              <input value={a[k]} onChange={(e) => edit(k, e.target.value)} />
            </label>
          ))}
          <div className="columnas">
            <label>
              Radio en km
              <input
                type="number"
                min="0"
                max="100"
                value={a.radio}
                onChange={(e) => edit('radio', +e.target.value)}
              />
            </label>
            <label>
              Hora argentina
              <input
                type="number"
                min="0"
                max="23"
                value={a.hora}
                onChange={(e) => edit('hora', +e.target.value)}
              />
            </label>
            <label>
              Frecuencia
              <select value={a.frecuencia} onChange={(e) => edit('frecuencia', e.target.value)}>
                <option value="nunca">Desactivadas</option>
                <option value="diaria">Diaria</option>
                <option value="semanal">Semanal</option>
              </select>
            </label>
          </div>
          <div className="fila">
            <button
              className="btn-secondary"
              onClick={() =>
                a.lat != null
                  ? set({ ...d, ajustes: { ...a, lat: undefined, lon: undefined } })
                  : navigator.geolocation.getCurrentPosition(
                      (p) =>
                        set({
                          ...d,
                          ajustes: {
                            ...a,
                            lat: +p.coords.latitude.toFixed(2),
                            lon: +p.coords.longitude.toFixed(2),
                          },
                        }),
                      () => msg('Ubicación no disponible'),
                    )
              }
            >
              {a.lat != null ? 'Quitar ubicación' : 'Usar ubicación aproximada'}
            </button>
            <button className="btn-primary" disabled={busy} onClick={() => save('ajustes', a)}>
              Guardar preferencias
            </button>
          </div>
        </section>
      </>
    );
  }
  return (
    <Suspense fallback={<p>Cargando…</p>}>
      <a href="/">← Inicio</a>
      {!['pro', 'oferta'].includes(seccion) && <h1>{titulo}</h1>}
      {err && <p role="alert">{err}</p>}
      {vista()}
      {err && d && <p role="status">{err}</p>}
    </Suspense>
  );
}
