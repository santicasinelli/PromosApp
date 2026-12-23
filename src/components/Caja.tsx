import { useEffect, useRef, useState } from 'react';
import { ars } from '../lib/ahorro';
import { api } from '../lib/apiAhorro';
import { Condiciones } from './Oferta';
export default function Caja({ auth }: { auth: boolean }) {
  const [codigo, code] = useState(''),
    [compra, amount] = useState(''),
    [unidades, units] = useState(1),
    [sucursal, branch] = useState(''),
    [list, set] = useState<any[]>([]),
    [err, msg] = useState(''),
    [busy, wait] = useState(false),
    [q, quote] = useState<any>(),
    [central, head] = useState(false),
    [authorized, allow] = useState(false),
    [scan, camera] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const fragment = location.hash.slice(1);
    if (/^[a-f0-9]{64}$/.test(fragment)) {
      history.replaceState(history.state, '', location.pathname);
      sessionStorage.setItem('promos-caja', JSON.stringify({ fragment, fin: Date.now() + 120000 }));
    }
    if (!auth) return;
    const pending = JSON.parse(sessionStorage.getItem('promos-caja') || 'null');
    sessionStorage.removeItem('promos-caja');
    if (pending?.fin > Date.now()) code(pending.fragment);
    fetch('/api/plataforma/sucursales?caja=1')
      .then((r) => r.json())
      .then((x) =>
        Array.isArray(x.filas)
          ? (head(x.central), branch(x.central ? '' : x.filas[0]?.id), allow(true), set(x.filas))
          : msg(x.error),
      )
      .catch(() => msg('Error al consultar sucursales'));
  }, []);
  useEffect(() => {
    if (!scan) return;
    let stream: MediaStream | undefined,
      stop = false,
      t: ReturnType<typeof setInterval>;
    async function start() {
      const { default: decode } = await import('jsqr');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (stop) {
        stream.getTracks().forEach((x) => x.stop());
        return;
      }
      const v = video.current!;
      v.srcObject = stream;
      await v.play();
      if (stop) return;
      const canvas = document.createElement('canvas'),
        ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      t = setInterval(() => {
        canvas.width = v.videoWidth;
        canvas.height = v.videoHeight;
        if (!canvas.width) return;
        ctx.drawImage(v, 0, 0);
        const qr = decode(
          ctx.getImageData(0, 0, canvas.width, canvas.height).data,
          canvas.width,
          canvas.height,
        );
        const token = qr?.data.split('#').pop();
        if (token && /^[a-f0-9]{64}$/.test(token)) {
          code(token);
          camera(false);
          quote(null);
        }
      }, 250);
    }
    start().catch(() => {
      camera(false);
      msg('No pudimos abrir la cámara. Usá el código numérico.');
    });
    return () => {
      stop = true;
      clearInterval(t);
      stream?.getTracks().forEach((x) => x.stop());
    };
  }, [scan]);
  async function submit() {
    wait(true);
    msg('');
    try {
      const x = await api(q ? 'confirmar' : 'cotizar', {
        codigo,
        compra: Number(compra),
        unidades,
        sucursal,
        ahorro: q?.ahorro,
        cotizacion: q?.cotizacion,
        comision: q?.comision,
      });
      quote(x);
    } catch (e: any) {
      msg(e.message);
      quote(null);
    } finally {
      wait(false);
    }
  }
  if (!auth)
    return (
      <section className="panel">
        <h2>Ingresá con la cuenta de la sucursal</h2>
        <p>Abrir el QR no registra un canje ni genera cargos. El código dura dos minutos.</p>
        <a className="btn-primary" href="/login?redirect=/caja">
          Ingresar a caja
        </a>
      </section>
    );
  if (!authorized)
    return (
      <section className="panel">
        <p>{err || 'Comprobando permisos de caja…'}</p>
        <p>El escaneo no genera cargos.</p>
      </section>
    );
  if (q?.recibo)
    return (
      <section className="panel">
        <img className="mx-auto h-28 motion-safe:animate-pulse" src="/promos/mascot.webp" alt="" />
        <h2>Canje confirmado</h2>
        {q.recibo}
        <p>
          Descuento {ars(q.ahorro)} · Total {ars(q.total)} · Comisión {ars(q.comision)}
        </p>
        <button
          className="btn-primary"
          onClick={() => {
            code('');
            amount('');
            quote(null);
            units(1);
          }}
        >
          Nuevo canje
        </button>
      </section>
    );
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        if (!q) submit();
      }}
      onChange={() => quote(null)}
    >
      <fieldset disabled={busy}>
        <p>Escanear y calcular es gratis. Aplicá el descuento antes de confirmar.</p>
        <button type="button" className="btn-secondary" onClick={() => camera(!scan)}>
          {scan ? 'Cerrar cámara' : 'Escanear QR'}
        </button>
        {scan && <video ref={video} muted playsInline />}
        <label>
          Código temporal
          <input required inputMode="numeric" value={codigo} onChange={(e) => code(e.target.value.trim())} />
        </label>
        <label>
          Sucursal
          <select value={sucursal} onChange={(e) => branch(e.target.value)}>
            {central && <option value="">Casa central</option>}
            {list.map((s) => (
              <option key={s.id} value={s.id}>
                {s.direccion}
              </option>
            ))}
          </select>
        </label>
        <label>
          Importe elegible
          <input
            required
            min=".01"
            type="number"
            step=".01"
            value={compra}
            onChange={(e) => amount(e.target.value)}
          />
        </label>
        <label>
          Unidades de igual valor
          <input required type="number" min={1} value={unidades} onChange={(e) => units(+e.target.value)} />
        </label>
        {q && (
          <div className="panel">
            <h2>{q.nombre}</h2>
            <Condiciones r={q.reglas} />
            <p>
              Compra {ars(q.compra)} · Ahorro {ars(q.ahorro)}
            </p>
            <h2>Total {ars(q.total)}</h2>
            <p>Comisión al confirmar · {ars(q.comision)}</p>
            {q.saldo != null && <p>Tope restante {ars(q.saldo)}</p>}
          </div>
        )}
        {err && <p role="alert">{err}</p>}
        <button
          type={q ? 'button' : 'submit'}
          onClick={q ? () => submit() : undefined}
          disabled={scan}
          className="btn-primary"
        >
          {q ? 'Confirmo que apliqué el descuento' : 'Calcular descuento'}
        </button>
      </fieldset>
    </form>
  );
}
