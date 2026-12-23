import { useState } from 'react';
import { api } from '../lib/apiAhorro';
import { diaAR } from '../lib/ahorro';
export default function Editorial({ original, refresh }: { original?: any; refresh: () => void }) {
  const [d, set] = useState<any>(),
    [msg, show] = useState(''),
    [comercio, choose] = useState(original?.id_comercio || ''),
    [busy, wait] = useState(false);
  const [tipo, modalidad] = useState('porcentaje');
  function catalogo() {
    if (d) return;
    api('catalogo')
      .then(set)
      .catch((e) => show(e.message));
  }
  async function publish(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    wait(true);
    show('');
    try {
      await api('editorial', {
        ...Object.fromEntries(f),
        comercio,
        origen: original?.id,
        acuerdo: f.has('acuerdo'),
        valor: Number(f.get('valor')),
      });
      form.reset();
      modalidad('porcentaje');
      if (!original) choose('');
      show('Publicación programada');
      refresh();
    } catch (e: any) {
      show(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) catalogo();
      }}
    >
      <summary>{original ? 'Publicar 2×1 acordado' : 'Cargar oferta pública de Tandil'}</summary>
      {msg && <p role="status">{msg}</p>}
      {d && (
        <form onSubmit={publish}>
          <fieldset disabled={busy}>
            <label>
              Comercio
              <select
                required
                value={comercio}
                disabled={!!original}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">Elegí un comercio</option>
                {d.comercios.map((x: any) => (
                  <option value={x.id} key={x.id}>
                    {x.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Categoría
              <select required name="categoria" defaultValue={original?.id_categoria}>
                {d.categorias.map((x: any) => (
                  <option value={x.id} key={x.id}>
                    {x.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Oferta
              <input
                required
                name="nombre"
                maxLength={140}
                defaultValue={original ? '2×1 · ' + original.nombre : ''}
              />
            </label>
            {original ? (
              <>
                <label>
                  Sucursal
                  <select name="sucursal">
                    <option value="">Casa central</option>
                    {d.sucursales
                      .filter((x: any) => x.comercio === comercio)
                      .map((x: any) => (
                        <option value={x.id} key={x.id}>
                          {x.direccion}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  <input type="checkbox" required name="acuerdo" />
                  El comercio aceptó el 2×1 y la comisión por canje confirmado.
                </label>
              </>
            ) : (
              <>
                <label>
                  Descuento
                  <select name="tipo" value={tipo} onChange={(e) => modalidad(e.target.value)}>
                    <option value="porcentaje">Porcentaje</option>
                    <option value="pesos">Importe fijo</option>
                    <option value="cantidad">2×1</option>
                  </select>
                </label>
                {tipo !== 'cantidad' && (
                  <label>
                    {tipo === 'pesos' ? 'Pesos' : 'Porcentaje'}
                    <input
                      type="number"
                      name="valor"
                      min=".01"
                      step=".01"
                      max={tipo === 'pesos' ? 999999999 : 100}
                      required
                    />
                  </label>
                )}
              </>
            )}
            <label>
              Fuente pública
              <input required type="url" name="fuente" placeholder="https://…" />
            </label>
            <label>
              Foto opcional
              <input type="url" name="imagen" placeholder="https://…" />
            </label>
            <label>
              Video vertical opcional
              <input name="video" type="url" placeholder="https://…/video.mp4" />
            </label>
            <label>
              {original || tipo === 'cantidad' ? 'Precio habitual por las dos unidades' : 'Precio habitual'}{' '}
              (opcional, con foto)
              <input name="antes" type="number" min="0.01" max="999999999" step=".01" />
            </label>
            <div className="columnas">
              <label>
                Desde
                <input required type="date" name="inicio" defaultValue={diaAR()} />
              </label>
              <label>
                Hasta inclusive
                <input required type="date" name="fin" min={diaAR()} />
              </label>
            </div>
            <label>
              Condiciones
              <textarea required name="condiciones" maxLength={1000} />
            </label>
            <button className="btn-primary">Publicar gratis</button>
          </fieldset>
        </form>
      )}
    </details>
  );
}
