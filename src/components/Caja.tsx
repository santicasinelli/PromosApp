import { useEffect, useRef, useState } from 'react';
import { ars } from '../lib/ahorro';
import { api } from '../lib/apiAhorro';
import { Condiciones } from './Oferta';
export default function Caja() {
  const [codigo, code] = useState(''),
    [compra, amount] = useState(''),
    [unidades, units] = useState(1),
    [sucursal, branch] = useState(''),
    [list, set] = useState<any[]>([]),
    [err, msg] = useState(''),
    [busy, wait] = useState(false),
    [q, quote] = useState<any>(),
    [scan, camera] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    fetch('/api/plataforma/sucursales')
      .then((r) => r.json())
      .then((x) => (Array.isArray(x) ? set(x) : msg(x.error)))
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
        if (qr && /^[a-f0-9]{64}$/.test(qr.data)) {
          code(qr.data);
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
      });
      quote(x);
    } catch (e: any) {
      msg(e.message);
      quote(null);
    } finally {
      wait(false);
    }
  }
  if (q?.recibo)
    return (
      <section className="panel">
        <h2>Canje confirmado</h2>
        {q.recibo}
        <p>
          Descuento {ars(q.ahorro)} · Total {ars(q.total)}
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
        submit();
      }}
      onChange={() => quote(null)}
    >
      <fieldset disabled={busy}>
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
            <option value="">Casa central</option>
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
            {q.saldo != null && <p>Tope restante {ars(q.saldo)}</p>}
          </div>
        )}
        {err && <p role="alert">{err}</p>}
        <button disabled={scan} className="btn-primary">
          {q ? 'Confirmo que apliqué el descuento' : 'Calcular descuento'}
        </button>
      </fieldset>
    </form>
  );
}
