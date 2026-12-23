import { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ars, combinar, type Campania } from '../lib/ahorro';
import { api } from '../lib/apiAhorro';
export function Condiciones({ r }: { r: Campania }) {
  const periodo = { day: 'día', week: 'semana', month: 'mes' }[r.periodo];
  return (
    <>
      <strong>
        {r.tipo === 'cantidad'
          ? r.lleva + '×' + r.paga + ' en unidades de igual valor'
          : r.valor
            ? r.tipo === 'porcentaje'
              ? r.valor + '% de descuento'
              : ars(r.valor) + ' de descuento'
            : ''}
      </strong>
      <p>
        {r.inicio && 'Desde ' + r.inicio} {r.fin && 'hasta ' + r.fin}
      </p>
      {r.minimo > 0 && <p>Compra mínima de {ars(r.minimo)}</p>}
      {r.tope > 0 && <p>Hasta {ars(r.tope)} por compra</p>}
      {r.acumulado > 0 && (
        <p>
          Hasta {ars(r.acumulado)} por {periodo}
        </p>
      )}
      {r.usos > 0 && (
        <p>
          {r.usos} canjes por {periodo}
        </p>
      )}
      {r.cupo > 0 && <p>Cupo total de {r.cupo} canjes</p>}
      {r.incluidos && <p>Incluye {r.incluidos}</p>}
      {r.excluidos && <p>Excluye {r.excluidos}</p>}
      <p>{r.condiciones}</p>
      {r.fuente && (
        <a href={r.fuente} target="_blank" rel="noopener noreferrer">
          Ver fuente de la oferta ↗
        </a>
      )}
      <p>{r.combinable ? 'Acumulable solo con beneficios confirmados' : 'Sin acumulación confirmada'}</p>
    </>
  );
}
export default function Oferta({
  promo,
  auth,
  deep = false,
  descubrir = false,
}: {
  promo: string;
  auth: boolean;
  deep?: boolean;
  descubrir?: boolean;
}) {
  const [data, set] = useState<any>(),
    [error, msg] = useState(''),
    [saldo, setSaldo] = useState<any>(),
    [busy, wait] = useState(false),
    [ahora, tick] = useState(Date.now());
  const run = async (fn: () => Promise<any>) => {
    wait(true);
    msg('');
    try {
      await fn();
    } catch (e: any) {
      msg(e.message);
    } finally {
      wait(false);
    }
  };
  const registrar = (tipo: string) =>
    (descubrir
      ? fetch('/api/descubrir', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ promo, tipo }),
          keepalive: true,
        })
      : api('evento', { promo, tipo })
    ).catch(() => {});
  useEffect(() => {
    void run(async () => {
      const x = await api('detalle', { promo });
      set(x);
      if (!descubrir) registrar('vista');
      if (x.card.seller.campania?.canjeable && auth) setSaldo(await api('consultar', { promo }));
    });
  }, [promo]);
  useEffect(() => {
    if (!saldo?.vence) return;
    const t = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [saldo]);
  if (!data)
    return (
      <div className="rounded-xl bg-white p-3 text-ink">
        {error || 'Consultando condiciones…'}
        {error && (
          <p>
            <a href="/">Volver al inicio</a>
          </p>
        )}
      </div>
    );
  const { card, sucursales, bancos, medios } = data,
    s = card.seller,
    r: Campania = s.campania;
  const seg = Math.ceil((Date.parse(saldo?.vence) - ahora) / 1000);
  const url = location.origin + (descubrir ? '/descubrir?id=' : '/oferta?id=') + promo;
  const route = (dest: string, label: string) => (
    <a
      key={dest}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => registrar('ruta')}
      href={'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(dest)}
    >
      Cómo llegar · {label}
    </a>
  );
  const estimar = (original: number, precio: number, sucursal?: string) => {
    const best = combinar(
      original,
      precio,
      promo,
      s.id,
      r?.combinable && !r.canjeable,
      bancos,
      medios,
      undefined,
      sucursal,
    );
    if (!best) return null;
    return (
      <div className="rounded-xl bg-sand p-3" key={sucursal || 'central'}>
        <b>
          {best.b.medio} · {best.b.porcentaje}% {best.b.tipo === 'caja' ? 'en caja' : 'de reintegro'}
        </b>
        <p>
          Pagás {ars(best.caja)} en caja. Costo estimado de {ars(best.efectivo)}. Ahorro total de{' '}
          {ars(best.ahorro)}.
        </p>
        <small>{best.b.condiciones} Sujeto a tu saldo de reintegro disponible.</small>{' '}
        <a href={best.b.fuente}>Fuente oficial</a>
      </div>
    );
  };
  return (
    <section className="panel">
      {deep && (
        <>
          <h1>{card.title}</h1>
          <a href={'/comercio/' + s.id}>{s.business_name}</a>
          {card.image_url && <img className="my-3 max-h-80 rounded-2xl" src={card.image_url} alt="" />}
          <p>{card.description}</p>
          {card.promo_price != null && <h2>{ars(card.promo_price)}</h2>}
        </>
      )}
      {auth ? (
        <button
          className="btn-secondary"
          disabled={busy || data.interesado}
          onClick={() =>
            run(async () => {
              await api('evento', { promo, tipo: 'interes' });
              set({ ...data, interesado: true });
            })
          }
        >
          {data.interesado ? '✓ Interés registrado' : 'Me interesa'}
        </button>
      ) : (
        <a
          href={
            '/login?redirect=' + encodeURIComponent((descubrir ? '/descubrir' : '/oferta') + '?id=' + promo)
          }
        >
          Ingresá para marcar tu interés
        </a>
      )}{' '}
      {data.verificado && <small>✓ Comercio verificado</small>}
      {card.vence && (
        <p>
          Publicación hasta{' '}
          {new Date(new Date(card.vence).getTime() - 1).toLocaleDateString('es-AR', {
            timeZone: 'America/Argentina/Buenos_Aires',
          })}
        </p>
      )}
      {r && (
        <>
          <h2>{r.canjeable ? 'Exclusiva con QR' : 'Oferta pública'}</h2>
          <Condiciones r={r} />
          {r.productos.map((p, i) => (
            <div key={i} className="my-3 border-t pt-2">
              <div className="fila">
                <img className="h-16 w-16 rounded-xl object-cover" src={p.foto} alt="" />
                <div>
                  <b>{p.nombre}</b>
                  <p>
                    {p.disponible ? (
                      <>
                        <del>{ars(p.antes)}</del> {ars(p.precio)} · Ahorrás {ars(p.antes - p.precio)}
                      </>
                    ) : (
                      'Agotado'
                    )}
                  </p>
                </div>
              </div>
              {p.descripcion}
              {p.disponible && !r.sucursales.length && estimar(p.antes, p.precio)}
            </div>
          ))}
          {!r.productos.length && card.original_price > card.promo_price && card.promo_price != null && (
            <p>Ahorro potencial de {ars(card.original_price - card.promo_price)}</p>
          )}
          {!r.productos.length && !r.sucursales.length && estimar(card.original_price, card.promo_price)}
          {r.canjeable && (
            <div className="my-3">
              {saldo ? (
                <>
                  <p>
                    {saldo.restante != null && 'Te quedan ' + ars(saldo.restante) + ' · '}
                    {saldo.usos} canjes en el período{' '}
                    {saldo.cupo != null && '· ' + saldo.cupo + ' cupos disponibles'}
                  </p>
                  {saldo.token && seg > 0 ? (
                    <div className="grid justify-items-center gap-2">
                      <QRCodeSVG value={saldo.url} size={210} marginSize={4} />
                      <p>Mostralo en caja. Válido por dos minutos.</p>
                      <strong className="text-2xl tracking-widest">{saldo.pin}</strong>Vence en {seg} s
                    </div>
                  ) : (
                    <button
                      className="btn-primary"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          tick(Date.now());
                          setSaldo(
                            await api('emitir', { promo, desde: descubrir ? 'descubrir' : undefined }),
                          );
                        })
                      }
                    >
                      {descubrir ? 'Generar QR de 2 minutos' : 'Usar promoción'}
                    </button>
                  )}
                </>
              ) : (
                !auth && (
                  <a
                    href={
                      '/login?redirect=' +
                      encodeURIComponent((descubrir ? '/descubrir' : '/oferta') + '?id=' + promo)
                    }
                  >
                    Ingresá para canjear
                  </a>
                )
              )}
            </div>
          )}
        </>
      )}
      {sucursales.map((x: any) => (
        <p key={x.id}>
          {route(x.lat + ',' + x.lon, x.direccion)}
          {estimar(card.original_price, card.promo_price, x.id)}
        </p>
      ))}
      {!s.online && !r?.sucursales.length && s.address && route(s.address + ', ' + s.city, s.address)}
      <div className="fila">
        {deep && (
          <button
            className="btn-secondary"
            onClick={() =>
              run(async () => {
                if (navigator.share) await navigator.share({ title: card.title, url });
                else {
                  await navigator.clipboard.writeText(url);
                  msg('Enlace copiado');
                }
                registrar('compartir');
              })
            }
          >
            Compartir
          </button>
        )}
        {auth ? (
          <>
            <button
              className="btn-secondary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await api('seguir', { comercio: s.id, seguir: !data.seguido });
                  set({ ...data, seguido: !data.seguido });
                })
              }
            >
              {data.seguido ? 'Dejar de seguir' : 'Seguir comercio'}
            </button>
            <button
              onClick={() =>
                run(async () => {
                  const motivo = prompt('¿Qué problema encontraste?');
                  if (motivo) {
                    await api('denunciar', { promo, motivo });
                    msg('Recibimos tu denuncia');
                  }
                })
              }
            >
              Denunciar
            </button>
          </>
        ) : (
          <a
            href={
              '/login?redirect=' + encodeURIComponent((descubrir ? '/descubrir' : '/oferta') + '?id=' + promo)
            }
          >
            Ingresar
          </a>
        )}
      </div>
      <p role="status">{error}</p>
    </section>
  );
}
