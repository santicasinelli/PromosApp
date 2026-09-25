import { useEffect, useRef, useState, useCallback } from 'react';
import PromoCardReact from './PromoCardReact';
import { getSupabaseBrowserClient } from '../lib/supabaseBrowser';

const supabase = getSupabaseBrowserClient();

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
}

const EMPTY_FORM: PromoForm = {
  nombre: '',
  descripcion: '',
  image_url: '',
  id_categoria: null,
  precio: '',
  id_oferta: null,
  oferta_personalizada: '',
};

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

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
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [published, setPublished] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dirtyRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fieldRefs = useRef<(HTMLElement | null)[]>([]);

  const [step, setStep] = useState(0);
  const STEP_COUNT = 6;

  function stepCls(i: number) {
    return `absolute inset-0 flex flex-col gap-2 transition-[opacity,transform] duration-200 ease-out ${
      i === step ? 'visible translate-x-0 opacity-100' : 'invisible pointer-events-none translate-x-2 opacity-0'
    }`;
  }

  function setFieldRef(i: number) {
    return (el: HTMLElement | null) => {
      fieldRefs.current[i] = el;
    };
  }

  function nextStep() {
    if (step === 0 && !form.nombre.trim()) return;
    if (step < STEP_COUNT - 1) setStep(step + 1);
  }

  useEffect(() => {
    const el = fieldRefs.current[step];
    if (!el) return;
    const t = setTimeout(() => el.focus(), 80);
    return () => clearTimeout(t);
  }, [step]);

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
          setPublished(data.promo.estado === 'PUBLISHED' || data.promo.estado === 'ACTIVE');
          setForm({
            nombre: data.promo.nombre ?? '',
            descripcion: data.promo.descripcion ?? '',
            image_url: data.promo.image_url ?? '',
            id_categoria: data.promo.id_categoria ?? null,
            precio: data.promo.precio?.toString() ?? '',
            id_oferta: data.promo.id_oferta ?? null,
            oferta_personalizada: data.promo.oferta_personalizada ?? '',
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

  const handleImageUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);

    if (!ALLOWED_TYPES.includes(file.type)) {
      setUploadError('Formato no permitido. Usá JPG, PNG o WebP.');
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setUploadError('La imagen supera los 5 MB.');
      return;
    }

    setUploading(true);
    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const fileName = `${promoId || 'temp'}_${Date.now()}.${ext}`;
      const filePath = `promos/${fileName}`;

      const { data, error } = await supabase.storage
        .from('promo-images')
        .upload(filePath, file, { contentType: file.type });

      if (error) throw error;

      const { data: urlData } = supabase.storage
        .from('promo-images')
        .getPublicUrl(filePath);

      update('image_url', urlData.publicUrl);
    } catch (err: any) {
      setUploadError(err.message || 'Error al subir la imagen');
    } finally {
      setUploading(false);
    }
  }, [promoId]);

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
    <div className="relative mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-2">
      {/* Izquierda: formulario de carga */}
      <div>
        <div className="relative mb-4 flex items-center justify-center">
          <a href="/seller/dashboard" className="absolute left-0 text-sm font-medium text-ink-soft transition-colors hover:text-brand">
            ← volver
          </a>
          <h1 className="font-display text-xl font-bold">Crear publicación</h1>
        </div>

        <div className="flex flex-col rounded-card border border-sand-300 bg-white p-5 shadow-card">
          <div className="relative min-h-[290px]">
            {/* PASO 1: Título */}
            <section className={stepCls(0)}>
              <label htmlFor="nombre" className="mb-1 block text-center text-lg font-semibold text-ink">
                Título de la promo
              </label>
              <input
                id="nombre"
                ref={setFieldRef(0)}
                value={form.nombre}
                onChange={(e) => update('nombre', e.target.value)}
                className="input-field"
                placeholder="Ej: Pizza grande + bebida 2x1"
              />
              <p className="text-xs text-ink-soft">
                Este es el nombre que van a ver tus clientes.
              </p>
              {step === 0 && !form.nombre.trim() && (
                <p className="text-xs text-red-600">Completá el título para continuar.</p>
              )}
            </section>

            {/* PASO 2: Descripción */}
            <section className={stepCls(1)}>
              <label htmlFor="descripcion" className="mb-1 block text-center text-lg font-semibold text-ink">
                Descripción
              </label>
              <textarea
                id="descripcion"
                ref={setFieldRef(1)}
                value={form.descripcion}
                onChange={(e) => update('descripcion', e.target.value)}
                rows={4}
                className="input-field"
                placeholder="Condiciones, días válidos, etc."
              />
            </section>

            {/* PASO 3: Imagen */}
            <section className={stepCls(2)}>
              <span className="mb-1 block text-center text-lg font-semibold text-ink">
                Imagen de la promo
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                type="button"
                ref={setFieldRef(2)}
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="input-field flex w-full items-center justify-center gap-2"
              >
                {uploading ? (
                  <>
                    <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Subiendo...
                  </>
                ) : (
                  <>
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    {form.image_url ? 'Cambiar imagen' : 'Subir imagen'}
                  </>
                )}
              </button>
              {uploadError && (
                <p className="text-xs text-red-600">{uploadError}</p>
              )}
              <p className="text-xs text-ink-soft">
                JPG, PNG o WebP. Máximo 5 MB.
              </p>
              {form.image_url && (
                <img
                  src={form.image_url}
                  alt="Preview"
                  className="h-28 w-28 rounded-lg object-cover"
                />
              )}
            </section>

            {/* PASO 4: Categoría */}
            <section className={stepCls(3)}>
              <label htmlFor="category" className="mb-1 block text-center text-lg font-semibold text-ink">
                Categoría
              </label>
              <select
                id="category"
                ref={setFieldRef(3)}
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
            </section>

            {/* PASO 5: Precio */}
            <section className={stepCls(4)}>
              <label htmlFor="precio" className="mb-1 block text-center text-lg font-semibold text-ink">
                Precio
              </label>
              <input
                id="precio"
                ref={setFieldRef(4)}
                type="number"
                min={0}
                value={form.precio}
                onChange={(e) => update('precio', e.target.value)}
                className="input-field"
                placeholder="Ej: 14900"
              />
              <p className="text-xs text-ink-soft">Si no lo cargás, la promo se muestra sin precio.</p>
            </section>

            {/* PASO 6: Tipo de oferta */}
            <section className={stepCls(5)}>
              <label htmlFor="oferta" className="mb-1 block text-center text-lg font-semibold text-ink">
                Tipo de oferta
              </label>
              <select
                id="oferta"
                ref={setFieldRef(5)}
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
                className="input-field"
                placeholder="…o escribí una oferta personalizada (reemplaza la de arriba)"
              />
            </section>
          </div>

          <div className="mt-5 flex items-center gap-3 border-t border-sand-200 pt-4">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="shrink-0 text-sm font-medium text-ink-soft transition-colors hover:text-brand"
              >
                ← Anterior
              </button>
            )}

            <div className="flex flex-1 items-center justify-center gap-1.5">
              {Array.from({ length: STEP_COUNT }).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Paso ${i + 1}`}
                  aria-current={i === step ? 'step' : undefined}
                  disabled={i > step}
                  onClick={() => i < step && setStep(i)}
                  className={`h-2 rounded-full p-0 transition-all duration-200 ${
                    i === step
                      ? 'w-6 bg-brand'
                      : i < step
                        ? 'w-2 cursor-pointer bg-brand/40 hover:bg-brand/60'
                        : 'w-2 cursor-default bg-sand-300'
                  }`}
                />
              ))}
            </div>

            {step < STEP_COUNT - 1 ? (
              <button type="button" onClick={nextStep} className="btn-primary shrink-0">
                Siguiente →
              </button>
            ) : promoId ? (
              <a href={`/checkout?promo=${promoId}`} className="btn-primary shrink-0">
                {published ? 'Aplicar cambios' : 'Continuar a publicar →'}
              </a>
            ) : (
              <button type="button" disabled className="btn-primary shrink-0">
                Publicar…
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Derecha: live preview, tal como se ve en la app */}
      <div className="flex flex-col">
        <div className="relative mb-4 flex items-center justify-center">
          <h2 className="font-display text-xl font-bold">Vista previa</h2>
        </div>
        <div className="sticky top-24 flex flex-1 flex-col items-center justify-center rounded-card border border-sand-300 bg-white p-5 shadow-card">
          <div className="w-64">
            <PromoCardReact promo={previewPromo as any} />
          </div>
        </div>
      </div>

      {/* Divisor vertical: gris suave transparente, del header al footer */}
      <div className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-px -translate-x-1/2 bg-ink-soft/20 lg:block" />
    </div>
  );
}
