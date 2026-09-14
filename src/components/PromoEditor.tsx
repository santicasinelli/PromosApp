import { useEffect, useRef, useState } from 'react';
import PromoCardReact from './PromoCardReact';

interface Category {
  id: string;
  nombre: string;
}

interface Oferta {
  id: string;
  nombre: string;
}

interface PromoForm {
  nombre: string;
  descripcion: string;
  image_url: string;
  id_categoria: string | null;
  precio: string;
  id_oferta: string | null;
  oferta_personalizada: string;
  exclusiva: boolean;
  codigo: string;
}

const EMPTY_FORM: PromoForm = {
  nombre: '',
  descripcion: '',
  image_url: '',
  id_categoria: null,
  precio: '',
  id_oferta: null,
  oferta_personalizada: '',
  exclusiva: false,
  codigo: '',
};

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export default function PromoEditor({
  promoId: initialId,
  businessName,
}: {
  promoId?: string;
  businessName: string;
}) {
  const [promoId, setPromoId] = useState<string | undefined>(initialId);
  const [form, setForm] = useState<PromoForm>(EMPTY_FORM);
  const [categories, setCategories] = useState<Category[]>([]);
  const [ofertas, setOfertas] = useState<Oferta[]>([]);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [ready, setReady] = useState(false);
  const dirtyRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Catálogos (endpoints públicos ya cacheados).
  useEffect(() => {
    fetch('/api/categories')
      .then((r) => r.json())
      .then(setCategories)
      .catch(() => setCategories([]));
    fetch('/api/ofertas')
      .then((r) => r.json())
      .then(setOfertas)
      .catch(() => setOfertas([]));
  }, []);

  // Cargar la promo existente, o crear un borrador nuevo apenas se entra al creador.
  useEffect(() => {
    async function init() {
      if (initialId) {
        const res = await fetch(`/api/seller/promos/${initialId}`);
        const data = await res.json();
        if (data.promo) {
          setForm({
            nombre: data.promo.nombre ?? '',
            descripcion: data.promo.descripcion ?? '',
            image_url: data.promo.image_url ?? '',
            id_categoria: data.promo.id_categoria ?? null,
            precio: data.promo.precio?.toString() ?? '',
            id_oferta: data.promo.id_oferta ?? null,
            oferta_personalizada: data.promo.oferta_personalizada ?? '',
            exclusiva: data.promo.exclusiva ?? false,
            codigo: data.promo.codigo ?? '',
          });
        }
      } else {
        const res = await fetch('/api/seller/promos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nombre: 'Nueva promoción sin título' }),
        });
        const data = await res.json();
        if (data.promo?.id) {
          setPromoId(data.promo.id);
          setForm((f) => ({ ...f, nombre: data.promo.nombre }));
          // Actualiza la URL sin recargar, así un refresh no crea otro borrador.
          window.history.replaceState({}, '', `/seller/promo/${data.promo.id}`);
        }
      }
      setReady(true);
    }
    init();
  }, [initialId]);

  // Autoguardado con debounce cada vez que cambia el form.
  useEffect(() => {
    if (!ready || !promoId) return;
    dirtyRef.current = true;
    setSaveState('idle');

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setSaveState('saving');
      try {
        const res = await fetch(`/api/seller/promos/${promoId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nombre: form.nombre,
            descripcion: form.descripcion,
            image_url: form.image_url || null,
            id_categoria: form.id_categoria,
            precio: form.precio ? Number(form.precio) : null,
            // Regla de la base: o bien `id_oferta`, o bien `oferta_personalizada`
            // (nunca ambas) — se valida recién al publicar, pero lo mandamos
            // ya limpio para que el checkout no falle después.
            id_oferta: form.oferta_personalizada.trim() ? null : form.id_oferta,
            oferta_personalizada: form.oferta_personalizada.trim() || null,
            exclusiva: form.exclusiva,
            codigo: form.exclusiva ? form.codigo.trim().toUpperCase() || null : null,
          }),
        });
        if (!res.ok) throw new Error();
        dirtyRef.current = false;
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    }, 900);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, promoId, ready]);

  // Alerta de pérdida si hay cambios sin guardar (flujo 7 del brief).
  useEffect(() => {
    function handler(e: BeforeUnloadEvent) {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  function update<K extends keyof PromoForm>(key: K, value: PromoForm[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  const previewPromo = {
    id: promoId ?? 'preview',
    title: form.nombre || 'Título de tu promoción',
    image_url: form.image_url || null,
    original_price: null,
    promo_price: form.precio ? Number(form.precio) : null,
    is_gold: false,
    seller: { id: 'preview', business_name: businessName, city: '' },
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-2">
      {/* Izquierda: formulario de carga */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h1 className="font-display text-xl font-bold">Crear publicación</h1>
          <span className="text-xs text-ink-soft">
            {saveState === 'saving' && 'Guardando…'}
            {saveState === 'saved' && 'Guardado en Borradores ✓'}
            {saveState === 'error' && 'Error al guardar, reintentando…'}
          </span>
        </div>

        <div className="flex flex-col gap-3">
          <div>
            <label htmlFor="nombre" className="mb-1 block text-sm font-medium">
              Título
            </label>
            <input
              id="nombre"
              value={form.nombre}
              onChange={(e) => update('nombre', e.target.value)}
              className="input-field"
              placeholder="Ej: Pizza grande + bebida 2x1"
            />
          </div>

          <div>
            <label htmlFor="descripcion" className="mb-1 block text-sm font-medium">
              Descripción
            </label>
            <textarea
              id="descripcion"
              value={form.descripcion}
              onChange={(e) => update('descripcion', e.target.value)}
              rows={3}
              className="input-field"
              placeholder="Condiciones, días válidos, etc."
            />
          </div>

          <div>
            <label htmlFor="image_url" className="mb-1 block text-sm font-medium">
              URL de la imagen
            </label>
            <input
              id="image_url"
              value={form.image_url}
              onChange={(e) => update('image_url', e.target.value)}
              className="input-field"
              placeholder="https://..."
            />
          </div>

          <div>
            <label htmlFor="category" className="mb-1 block text-sm font-medium">
              Categoría
            </label>
            <select
              id="category"
              value={form.id_categoria ?? ''}
              onChange={(e) => update('id_categoria', e.target.value || null)}
              className="input-field"
            >
              <option value="">Elegí una categoría</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="precio" className="mb-1 block text-sm font-medium">
              Precio
            </label>
            <input
              id="precio"
              type="number"
              min={0}
              value={form.precio}
              onChange={(e) => update('precio', e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="oferta" className="mb-1 block text-sm font-medium">
              Tipo de oferta
            </label>
            <select
              id="oferta"
              value={form.oferta_personalizada.trim() ? '' : form.id_oferta ?? ''}
              disabled={!!form.oferta_personalizada.trim()}
              onChange={(e) => update('id_oferta', e.target.value || null)}
              className="input-field"
            >
              <option value="">Elegí una oferta estándar</option>
              {ofertas.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nombre}
                </option>
              ))}
            </select>
            <input
              value={form.oferta_personalizada}
              onChange={(e) => update('oferta_personalizada', e.target.value)}
              className="input-field mt-2"
              placeholder="…o escribí una oferta personalizada (reemplaza la de arriba)"
            />
          </div>

          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={form.exclusiva}
              onChange={(e) => update('exclusiva', e.target.checked)}
              className="rounded border-sand-300 text-brand focus:ring-brand"
            />
            Promo exclusiva (con código de 6 caracteres)
          </label>
          {form.exclusiva && (
            <div>
              <label htmlFor="codigo" className="mb-1 block text-sm font-medium">
                Código exclusivo
              </label>
              <input
                id="codigo"
                value={form.codigo}
                maxLength={6}
                onChange={(e) => update('codigo', e.target.value.toUpperCase())}
                className="input-field uppercase"
                placeholder="Ej: A7K92B"
              />
            </div>
          )}

          <a href="/seller/dashboard" className="btn-secondary mt-2 w-full">
            Volver a Mis promociones
          </a>
          {promoId && (
            <a href={`/checkout?promo=${promoId}`} className="btn-primary w-full">
              Continuar a publicar
            </a>
          )}
        </div>
      </div>

      {/* Derecha: live preview, tal como se ve en la app */}
      <div>
        <p className="mb-3 text-sm font-medium text-ink-soft">Así se va a ver en la app</p>
        <div className="sticky top-24 w-64">
          <PromoCardReact promo={previewPromo as any} />
        </div>
      </div>
    </div>
  );
}
