import { useEffect, useState } from 'react';
import { api } from '../lib/apiAhorro';
import { Condiciones } from './Oferta';
const nombres: Record<string, string> = {
  promo: 'Promociones',
  comercio: 'Comercios',
  ah_denuncia: 'Denuncias',
  ah_sucursal: 'Sucursales',
  ah_banco: 'Beneficios bancarios',
  usuario: 'Usuarios',
  ah_rol: 'Permisos',
  ah_audit: 'Auditoría',
  ah_miembro: 'Suscripciones',
  ah_config: 'Configuración',
  ah_movimiento: 'Ahorros y canjes',
  ah_factura: 'Facturas',
  plan_publicacion: 'Planes comerciales',
  adicional: 'Adicionales',
  ciudad: 'Ciudades',
  provincia: 'Provincias',
  ah_aviso: 'Notificaciones',
};
export default function Gestion() {
  const [tabla, select] = useState('promo'),
    [desde, page] = useState(0),
    [err, msg] = useState(''),
    [d, set] = useState<any>(),
    [busy, wait] = useState(false);
  async function load(k?: string, b?: any) {
    wait(true);
    msg('');
    try {
      if (k) await api(k, b);
      set(await api('gestion', { tabla, desde }));
    } catch (e: any) {
      msg(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    set(null);
    load();
  }, [tabla, desde]);
  function banco(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      datos: any = Object.fromEntries([...f].filter(([k, v]) => v && k !== 'id'));
    for (const k of ['minimo', 'tope', 'porcentaje']) datos[k] = Number(datos[k] || 0);
    datos.dias = String(datos.dias).split(',').map(Number);
    datos.compatible = f.has('compatible');
    load('banco', { datos, id: f.get('id') });
  }
  return (
    <fieldset disabled={busy} className="panel">
      {err && <p role="alert">{err}</p>}
      {d ? (
        <>
          <label>
            Sección
            <select
              value={tabla}
              onChange={(e) => {
                page(0);
                select(e.target.value);
              }}
            >
              {d.tablas.map((k: string) => (
                <option value={k} key={k}>
                  {nombres[k]}
                </option>
              ))}
            </select>
          </label>
          <p>{d.count} registros</p>
          {tabla === 'ah_banco' && (
            <details>
              <summary>Registrar o corregir beneficio</summary>
              <form onSubmit={banco}>
                <div className="columnas">
                  {[
                    'id',
                    'proveedor',
                    'medio',
                    'porcentaje',
                    'tope',
                    'minimo',
                    'dias',
                    'inicio',
                    'fin',
                    'categoria',
                    'fuente',
                    'comercio',
                    'sucursal',
                    'promo',
                    'condiciones',
                  ].map((k) => (
                    <label key={k}>
                      {k === 'dias'
                        ? 'Días ISO separados por coma (1 a 7)'
                        : k === 'id'
                          ? 'ID para corregir uno existente'
                          : k}
                      <input
                        required={!['id', 'comercio', 'sucursal', 'promo'].includes(k)}
                        name={k}
                        type={['inicio', 'fin'].includes(k) ? 'date' : 'text'}
                      />
                    </label>
                  ))}
                </div>
                <label>
                  Aplicación
                  <select name="tipo">
                    <option value="reintegro">Reintegro</option>
                    <option value="caja">En caja</option>
                  </select>
                </label>
                <label>
                  <input type="checkbox" name="compatible" />
                  Compatibilidad confirmada para toda la promoción
                </label>
                <button className="btn-primary">Enviar a revisión</button>
              </form>
            </details>
          )}
          {tabla === 'ciudad' && (
            <button
              className="btn-secondary"
              onClick={() =>
                load('ciudad', { nombre: prompt('Ciudad'), provincia: prompt('ID de provincia') })
              }
            >
              Agregar ciudad
            </button>
          )}
          {d.data.map((x: any) => {
            const id = x.id ?? x.usuario;
            const action = (k: string, label: string, valor = true) => (
              <button className="btn-secondary" onClick={() => load(k, { id, valor, revision: x.revision })}>
                {label}
              </button>
            );
            return (
              <details key={id}>
                <summary>
                  {x.nombre || x.datos?.proveedor || x.local || id} · {x.estado || x.rol || x.tipo || ''}
                </summary>
                {x.campania && <Condiciones r={x.campania} />}
                <dl>
                  {Object.entries(x).map(([k, v]) => (
                    <div key={k} className="my-2 border-b">
                      <dt className="text-sm font-bold">{k}</dt>
                      <dd>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
                    </div>
                  ))}
                </dl>
                <div className="fila">
                  {tabla === 'promo' && (
                    <>
                      {x.campania?.pro &&
                        action(
                          'aprobar',
                          x.aprobada ? 'Retirar aprobación' : 'Aprobar exclusiva',
                          !x.aprobada,
                        )}
                      {action('bloquear', x.bloqueada ? 'Restaurar' : 'Ocultar', !x.bloqueada)}
                    </>
                  )}
                  {tabla === 'ah_banco' && (
                    <>
                      <a href={x.datos.fuente} target="_blank" rel="noopener noreferrer">
                        Consultar fuente
                      </a>
                      {action(
                        'revisar',
                        x.estado === 'vigente' ? 'Retirar' : 'Confirmar fuente y publicar',
                        x.estado !== 'vigente',
                      )}
                    </>
                  )}
                  {tabla === 'ah_denuncia' && !x.resuelta && action('resolver', 'Marcar resuelta')}
                  {tabla === 'comercio' &&
                    action(
                      'verificar',
                      x.ah_verificado?.verificado ? 'Retirar verificación' : 'Verificar',
                      !x.ah_verificado?.verificado,
                    )}
                  {tabla === 'ah_miembro' &&
                    action('suspender', x.suspendido ? 'Restaurar' : 'Suspender', !x.suspendido)}
                  {tabla === 'usuario' && action('moderador', 'Dar permiso de moderación')}
                  {tabla === 'ah_rol' &&
                    x.rol === 'moderador' &&
                    action('moderador', 'Retirar permiso', false)}
                  {tabla === 'ah_config' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        load(
                          'config',
                          Object.fromEntries(
                            [...new FormData(e.currentTarget)].map(([k, v]) => [
                              k,
                              k === 'beneficios' ? v : Number(v),
                            ]),
                          ),
                        );
                      }}
                    >
                      {[
                        'mensual',
                        'precio_comercial',
                        'dias_comerciales',
                        'limite_pro',
                        'limite_inicial',
                      ].map((k) => (
                        <label key={k}>
                          {k}
                          <input type="number" min="1" name={k} defaultValue={x[k]} required />
                        </label>
                      ))}
                      <label>
                        Beneficios comerciales
                        <textarea name="beneficios" defaultValue={x.beneficios} />
                      </label>
                      <button className="btn-primary">Actualizar</button>
                    </form>
                  )}
                  {['plan_publicacion', 'adicional'].includes(tabla) && (
                    <button
                      className="btn-secondary"
                      onClick={() => {
                        const precio = prompt('Precio por día', x.precio_por_dia);
                        if (precio?.trim()) load('tarifa', { id, tabla, precio: Number(precio) });
                      }}
                    >
                      Cambiar tarifa
                    </button>
                  )}
                </div>
              </details>
            );
          })}
          <div className="fila">
            {desde > 0 && <button onClick={() => page(desde - 30)}>Anterior</button>}
            {desde + 30 < d.count && <button onClick={() => page(desde + 30)}>Siguiente →</button>}
          </div>
        </>
      ) : busy ? (
        'Cargando…'
      ) : (
        ''
      )}
    </fieldset>
  );
}
