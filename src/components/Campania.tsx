import { useEffect, useState } from 'react';
import { calcular, nuevoProducto, validar, type Campania } from '../lib/ahorro';
import { getSupabaseBrowserClient } from '../lib/supabaseBrowser';
export default function CampaniaForm({ r, cambiar }: { r: Campania; cambiar: (r: Campania) => void }) {
  const [error, setError] = useState('');
  const [locales, setLocales] = useState<any[]>([]);
  useEffect(() => {
    fetch('/api/plataforma/sucursales')
      .then((x) => x.json())
      .then((x) => Array.isArray(x) && setLocales(x))
      .catch(() => setError('No pudimos cargar las sucursales'));
  }, []);
  const update = (v: Partial<Campania>) => cambiar({ ...r, ...v });
  const lista = r.productos;
  const cambiarLista = (i: number, v: any) =>
    update({ productos: lista.map((p, j) => (i === j ? { ...p, ...v } : p)) });
  function mover(i: number, d: number) {
    const a = [...lista];
    a.splice(i + d, 0, ...a.splice(i, 1));
    update({ productos: a });
  }
  async function subir(i: number, file?: File) {
    if (!file) return;
    if (file.size > 5242880 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
      return setError('Usá JPG, PNG o WebP hasta 5 MB');
    setError('Subiendo…');
    const bucket = getSupabaseBrowserClient().storage.from('promo-images');
    const { data, error } = await bucket.upload(
      'promos/' + crypto.randomUUID() + '.' + file.type.split('/')[1],
      file,
    );
    if (error) return setError('No se pudo subir la imagen');
    cambiarLista(i, { foto: bucket.getPublicUrl(data.path).data.publicUrl });
    setError('');
  }
  function numero(
    k: 'minimo' | 'tope' | 'acumulado' | 'cupo' | 'usos' | 'valor' | 'lleva' | 'paga',
    label: string,
  ) {
    return (
      <label>
        {label}
        <input
          type="number"
          min="0"
          step="any"
          value={r[k] || ''}
          placeholder="0"
          onChange={(e) => update({ [k]: Number(e.target.value) })}
        />
      </label>
    );
  }
  return (
    <fieldset disabled={error === 'Subiendo…'} className="panel">
      <h2>¿Qué vas a ofrecer?</h2>
      <label>
        Video vertical opcional para Descubrir
        <input
          type="url"
          placeholder="https://…/video.mp4"
          pattern="https://.+"
          maxLength={1200}
          value={r.video || ''}
          onChange={(e) => update({ video: e.target.value.trim() || undefined })}
        />
      </label>
      <div className="columnas">
        <label>
          Modalidad
          <select
            value={r.modo}
            onChange={(e) => {
              const modo = e.target.value as Campania['modo'];
              if (
                modo !== 'varios' &&
                lista.length > (modo === 'general' ? 0 : 1) &&
                !confirm('¿Quitar los productos que sobran?')
              )
                return;
              update({
                modo,
                productos:
                  modo === 'general'
                    ? []
                    : lista.length
                      ? modo === 'producto'
                        ? lista.slice(0, 1)
                        : lista
                      : [nuevoProducto],
              });
            }}
          >
            <option value="general">Promoción general</option>
            <option value="producto">Un producto</option>
            <option value="varios">Varios productos</option>
          </select>
        </label>
        <label>
          Acceso
          <select
            value={String(r.canjeable)}
            onChange={(e) => update({ canjeable: e.target.value === 'true' })}
          >
            <option value="false">Pública · sin QR</option>
            <option value="true">Exclusiva con QR</option>
          </select>
        </label>
      </div>
      {lista.map((p, i) => {
        const calc = calcular(p.antes, 'precio', p.precio);
        return (
          <fieldset key={i} disabled={error === 'Subiendo…'} className="my-4 border-t pt-4">
            <legend>Producto {i + 1}</legend>
            <label>
              Nombre
              <input value={p.nombre} onChange={(e) => cambiarLista(i, { nombre: e.target.value })} />
            </label>
            <label>
              Descripción
              <input
                value={p.descripcion}
                onChange={(e) => cambiarLista(i, { descripcion: e.target.value })}
              />
            </label>
            {p.foto && <img src={p.foto} className="h-20 rounded-xl" alt={p.nombre} />}
            <label>
              Foto
              <input
                type="file"
                accept="image/jpeg,image/webp,image/png"
                onChange={(e) => subir(i, e.target.files?.[0])}
              />
            </label>
            <div className="columnas">
              <label>
                Precio anterior
                <input
                  type="number"
                  value={p.antes || ''}
                  onChange={(e) => cambiarLista(i, { antes: +e.target.value })}
                />
              </label>
              {(['precio', 'porcentaje', 'ahorro'] as const).map((k, j) => (
                <label key={k}>
                  {['Precio promo', 'Descuento (%)', 'Ahorro ($)'][j]}
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={calc[k]}
                    onChange={(e) =>
                      cambiarLista(i, { precio: calcular(p.antes, k, +e.target.value).precio })
                    }
                  />
                </label>
              ))}
            </div>
            <label>
              <input
                type="checkbox"
                checked={p.disponible}
                onChange={(e) => cambiarLista(i, { disponible: e.target.checked })}
              />
              Disponible
            </label>
            <div className="fila">
              {i > 0 && (
                <button className="btn-secondary" onClick={() => mover(i, -1)}>
                  ↑ Subir
                </button>
              )}
              {i < lista.length - 1 && (
                <button className="btn-secondary" onClick={() => mover(i, 1)}>
                  ↓ Bajar
                </button>
              )}
              {lista.length > 1 && (
                <button
                  className="btn-secondary"
                  onClick={() => update({ productos: lista.filter((_, j) => j !== i) })}
                >
                  Eliminar
                </button>
              )}
            </div>
          </fieldset>
        );
      })}
      {r.modo !== 'general' && (
        <button
          className="btn-secondary w-full"
          onClick={() => update({ modo: 'varios', productos: [...lista, nuevoProducto] })}
        >
          + Agregar otro producto
        </button>
      )}
      {error && <p role="status">{error}</p>}
      {(r.canjeable || r.modo === 'general') && (
        <>
          <p>
            {r.canjeable
              ? 'Requiere aprobación. El descuento se calcula sobre el importe elegible en caja.'
              : 'Podés usar la etiqueta de oferta del asistente o definir el descuento acá.'}
          </p>
          <div className="columnas">
            <label>
              Descuento
              <select value={r.tipo} onChange={(e) => update({ tipo: e.target.value as Campania['tipo'] })}>
                <option value="porcentaje">Porcentaje</option>
                <option value="pesos">Importe fijo</option>
                <option value="cantidad">Por cantidad</option>
              </select>
            </label>
            {r.tipo === 'cantidad' ? (
              <>
                {numero('lleva', 'Lleva')}
                {numero('paga', 'Paga · unidades de igual valor')}
              </>
            ) : (
              numero('valor', r.tipo === 'pesos' ? 'Pesos' : 'Porcentaje')
            )}
          </div>
        </>
      )}
      <div className="columnas">
        <label>
          Inicio
          <input type="date" value={r.inicio} onChange={(e) => update({ inicio: e.target.value })} />
        </label>
        <label>
          Vencimiento
          <input type="date" value={r.fin} onChange={(e) => update({ fin: e.target.value })} />
        </label>
      </div>
      <p>Elegí los días de publicación al programar, dentro de esta vigencia.</p>
      <details open={r.canjeable}>
        <summary>Condiciones y límites</summary>
        <div className="columnas">
          {numero('minimo', 'Compra mínima')}
          {numero('tope', 'Tope por compra')}
          {r.canjeable && (
            <>
              {numero('acumulado', 'Tope por persona')}
              {numero('usos', 'Canjes por persona')}
              {numero('cupo', 'Cupo total')}
              <label>
                Período por persona
                <select
                  value={r.periodo}
                  onChange={(e) => update({ periodo: e.target.value as Campania['periodo'] })}
                >
                  <option value="day">Día</option>
                  <option value="week">Semana</option>
                  <option value="month">Mes</option>
                </select>
              </label>
            </>
          )}
        </div>
        <p>Dejá en cero los límites que no correspondan.</p>
        {(['incluidos', 'excluidos', 'condiciones'] as const).map((k) => (
          <label key={k} className="capitalize">
            {k}
            <textarea value={r[k]} onChange={(e) => update({ [k]: e.target.value })} />
          </label>
        ))}
        <label>
          <input
            type="checkbox"
            checked={r.combinable}
            onChange={(e) => update({ combinable: e.target.checked })}
          />
          Admite beneficios bancarios confirmados
        </label>
        <label>
          <input
            type="checkbox"
            checked={r.disponible}
            onChange={(e) => update({ disponible: e.target.checked })}
          />
          Disponible
        </label>
        {locales.length > 0 && <p>Sin selección se aplica en casa central.</p>}
        {locales.map((s) => (
          <label key={s.id}>
            <input
              type="checkbox"
              checked={r.sucursales.includes(s.id)}
              onChange={(e) =>
                update({
                  sucursales: e.target.checked
                    ? [...r.sucursales, s.id]
                    : r.sucursales.filter((id) => id !== s.id),
                })
              }
            />
            {s.direccion}
          </label>
        ))}
      </details>
      <p className="text-brand">{validar(r)}</p>
    </fieldset>
  );
}
