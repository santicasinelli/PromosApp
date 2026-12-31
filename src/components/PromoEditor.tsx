import { useEffect, useRef, useState } from 'react';
import { catalog } from '../lib/productCatalog';
import PromoCardReact from './PromoCardReact';
import ImageCropper from './ImageCropper';
import { getSupabaseBrowserClient } from '../lib/supabaseBrowser';
import { CANALES, MEDIOS_PAGO, normalizarCanal, diasValidosDesdeColumnas } from '../lib/promos';
import type { PromoCanal, FiltroManual } from '../lib/promos';
import DiasValidosPicker, { type DiasModo, type DiasState } from './DiasValidosPicker';

// La portada de la tarjeta y el fondo del drawer son verticales (3:4).
const PROMO_IMAGE_ASPECT = 3 / 4;

const supabase = getSupabaseBrowserClient();

interface Oferta {
  id: string;
  nombre: string;
}

interface PromoForm {
  nombre: string;
  descripcion: string;
  image_url: string;
  categoria_slug: string | null;
  subcategoria_slug: string | null;
  precio: string;
  precio_anterior: string;
  id_oferta: string | null;
  oferta_personalizada: string;
  exclusiva: boolean;
  canal: PromoCanal;
  filtros_manuales: FiltroManual[];
  /** Días en que la promo se puede usar. `todos` = sin restricción (default). */
  dias_modo: DiasModo;
  /** Solo cuando `dias_modo === 'semana'`: días ISO (1 = lunes … 7 = domingo). */
  dias_semana: number[];
  /** Solo cuando `dias_modo === 'fechas'`: fechas 'YYYY-MM-DD'. */
  dias_fechas: string[];
}

const EMPTY_FORM: PromoForm = {
  nombre: '',
  descripcion: '',
  image_url: '',
  categoria_slug: null,
  subcategoria_slug: null,
  precio: '',
  precio_anterior: '',
  id_oferta: null,
  oferta_personalizada: '',
  exclusiva: false,
  canal: 'enlocal',
  filtros_manuales: [],
  dias_modo: 'todos',
  dias_semana: [],
  dias_fechas: [],
};

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export default function PromoEditor({
  promoId: initialId,
  businessName,
  logoUrl,
}: {
  promoId?: string;
  businessName: string;
  logoUrl?: string | null;
}) {
  const [promoId, setPromoId] = useState<string | undefined>(initialId);
  const [form, setForm] = useState<PromoForm>(EMPTY_FORM);
  const selectedGroup = catalog.find(g => g.slug === form.categoria_slug) ?? null;
  const selectedType = selectedGroup?.types.find(t => t.slug === form.subcategoria_slug) ?? null;
  const hasCategoryPair = !!selectedGroup && !!selectedType;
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
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const [stepsHeight, setStepsHeight] = useState<number | null>(null);

  const [step, setStep] = useState(0);
  const STEP_COUNT = 8;
  // El dominio del canal depende del comercio: si es online, la promo solo
  // puede ser 'online' (no hay local donde retirarla). Lo decide la base con
  // un trigger, pero el formulario ofrece una sola opción para no dejar que
  // el vendedor elija algo que va a ser rechazado.
  const [comercioOnline, setComercioOnline] = useState(false);

  function stepCls(i: number) {
    // `top-0 inset-x-0` y no `inset-0`: cada paso mide lo que mide su contenido
    // (si se estiran a `bottom:0` miden el contenedor y no hay forma de saber
    // cuánto alto hace falta).
    return `absolute inset-x-0 top-0 flex flex-col gap-2 transition-[opacity,transform] duration-200 ease-out ${
      i === step ? 'visible translate-x-0 opacity-100' : 'invisible pointer-events-none translate-x-2 opacity-0'
    }`;
  }

  function setFieldRef(i: number) {
    return (el: HTMLElement | null) => {
      fieldRefs.current[i] = el;
    };
  }

  function setSectionRef(i: number) {
    return (el: HTMLElement | null) => {
      sectionRefs.current[i] = el;
    };
  }

  // Los pasos son absolutos (para la transición cruzada) pero cada uno mide
  // distinto: el último con los checks es bastante más alto. El contenedor
  // toma la altura del paso visible para que nada se salga de la tarjeta.
  useEffect(() => {
    const el = sectionRefs.current[step];
    if (!el) return;
    const measure = () => setStepsHeight(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [step]);

  function nextStep() {
    if (step === 0 && !form.nombre.trim()) return;
    if (step === 2 && !form.image_url) return;
    if (step === 4 && (!form.categoria_slug || !form.subcategoria_slug)) return;
    if (step < STEP_COUNT - 1) setStep(step + 1);
  }

  useEffect(() => {
    const el = fieldRefs.current[step];
    if (!el) return;
    const t = setTimeout(() => el.focus(), 80);
    return () => clearTimeout(t);
  }, [step]);

  // Catálogo de ofertas (endpoint público ya cacheado).
  useEffect(() => {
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
          setComercioOnline(!!data.promo.comercio_online);
          const dv = diasValidosDesdeColumnas(
            data.promo.dias_modo,
            data.promo.dias_semana,
            data.promo.dias_fechas,
          );
          setForm({
            nombre: data.promo.nombre ?? '',
            descripcion: data.promo.descripcion ?? '',
            image_url: data.promo.image_url ?? '',
            categoria_slug: data.promo.categoria_slug ?? null,
            subcategoria_slug: data.promo.subcategoria_slug ?? null,
            precio: data.promo.precio?.toString() ?? '',
            precio_anterior: data.promo.precio_anterior?.toString() ?? '',
            id_oferta: data.promo.id_oferta ?? null,
            oferta_personalizada: data.promo.oferta_personalizada ?? '',
            exclusiva: !!data.promo.exclusiva,
            canal: normalizarCanal(data.promo.canal),
            filtros_manuales: data.promo.filtros_manuales ?? [],
            dias_modo: dv?.modo ?? 'todos',
            dias_semana: dv?.modo === 'semana' ? dv.dias : [],
            dias_fechas: dv?.modo === 'fechas' ? dv.fechas : [],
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
          setComercioOnline(!!data.promo.comercio_online);
          setForm((f) => ({
            ...f,
            nombre: data.promo.nombre,
            canal: data.promo.comercio_online ? 'online' : f.canal,
          }));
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
            // Solo se persiste el par cuando están las dos elegidas; si no, se
            // omite para no pisar una categoría válida ya guardada.
            ...(form.categoria_slug && form.subcategoria_slug
              ? { categoria_slug: form.categoria_slug, subcategoria_slug: form.subcategoria_slug }
              : {}),
            precio: form.precio ? Number(form.precio) : null,
            precio_anterior: form.precio_anterior ? Number(form.precio_anterior) : null,
            // Regla de la base: o bien `id_oferta`, o bien `oferta_personalizada`
            // (nunca ambas) — se valida recién al publicar, pero lo mandamos
            // ya limpio para que el checkout no falle después.
            id_oferta: form.oferta_personalizada.trim() ? null : form.id_oferta,
            oferta_personalizada: form.oferta_personalizada.trim() || null,
            exclusiva: form.exclusiva,
            // Si el comercio es online solo se manda 'online': mandar 'ambas'
            // haría fallar el update entero con el check_violation del trigger.
            canal: comercioOnline ? 'online' : form.canal,
            filtros_manuales: form.filtros_manuales,
            // Se mandan juntos para que el servidor siempre reciba un estado
            // coherente (modo + su lista), y `null` cuando es "todos los días".
            dias_modo: form.dias_modo === 'todos' ? null : form.dias_modo,
            dias_semana: form.dias_modo === 'semana' ? form.dias_semana : null,
            dias_fechas: form.dias_modo === 'fechas' ? form.dias_fechas : null,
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
  }, [form, promoId, ready, comercioOnline]);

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

  function toggleFiltroManual(slug: FiltroManual) {
    setForm((f) => ({
      ...f,
      filtros_manuales: f.filtros_manuales.includes(slug)
        ? f.filtros_manuales.filter((s) => s !== slug)
        : [...f.filtros_manuales, slug],
    }));
  }

  const [cropFile, setCropFile] = useState<File | null>(null);

  // El archivo elegido no se sube directo: primero pasa por la vista de
  // recorte, para que la foto entre en la portada (3:4) sin deformarse.
  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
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

    setCropFile(file);
  }

  async function uploadBlob(blob: Blob) {
    setUploadError(null);
    setUploading(true);
    try {
      const isWebp = blob.type === 'image/webp';
      const ext = isWebp ? 'webp' : 'jpg';
      const fileName = `${promoId || 'temp'}_${Date.now()}.${ext}`;
      const filePath = `promos/${fileName}`;

      const { error } = await supabase.storage
        .from('promo-images')
        .upload(filePath, blob, { contentType: blob.type || 'image/webp' });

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
  }

  const offerLabel =
    form.oferta_personalizada.trim() ||
    ofertas.find((o) => o.id === form.id_oferta)?.nombre ||
    '';

  const previewPromo = {
    id: promoId ?? 'preview',
    title: form.nombre || 'Título de tu promoción',
    image_url: form.image_url || null,
    original_price: form.precio_anterior ? Number(form.precio_anterior) : null,
    promo_price: form.precio ? Number(form.precio) : null,
    is_gold: false,
    // Para que el vendedor vea el logo de exclusiva en la vista previa.
    exclusiva: form.exclusiva,
    offer_label: offerLabel || null,
    description: form.descripcion.trim() || null,
    // Se recalcula en vivo mientras el vendedor elige los días en el paso 4.
    dias_validos: diasValidosDesdeColumnas(form.dias_modo, form.dias_semana, form.dias_fechas),
    seller: { id: 'preview', business_name: businessName, city: '', logo_url: logoUrl ?? null },
  };

  return (
    <div className="relative mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-2">
      {/* Izquierda: formulario de carga */}
      <div>
        <div className="relative mb-4 flex items-center justify-center">
          <a href="/seller/dashboard" className="absolute left-0 inline-flex items-center gap-1 text-sm font-medium text-ink-soft transition-colors hover:text-brand">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            volver
          </a>
          <h1 className="font-display text-xl font-bold">Crear publicación</h1>
        </div>

        <div className="flex flex-col rounded-card border border-sand-300 bg-white p-5 shadow-card">
          <div
            style={stepsHeight ? { height: `${stepsHeight}px` } : undefined}
            className="relative min-h-[290px] transition-[height] duration-200 ease-out"
          >
            {/* PASO 1: Título */}
            <section ref={setSectionRef(0)} className={stepCls(0)}>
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
            <section ref={setSectionRef(1)} className={stepCls(1)}>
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
            <section ref={setSectionRef(2)} className={stepCls(2)}>
              <span className="mb-1 block text-center text-lg font-semibold text-ink">
                Imagen de la promo
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageSelect}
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
                JPG, PNG o WebP. Máximo 5 MB. Después vas a poder recortarla para
                la portada.
              </p>
              {step === 2 && !form.image_url && (
                <p className="text-xs text-red-600">
                  Subí una imagen para continuar: es la foto que se ve en la tarjeta.
                </p>
              )}
              {form.image_url && (
                <img
                  src={form.image_url}
                  alt="Preview"
                  className="h-28 w-28 rounded-lg object-cover"
                />
              )}
            </section>

            {/* PASO 4: Días de la promo (opcional; default = todos los días) */}
            <section ref={setSectionRef(3)} className={stepCls(3)}>
              <span className="mb-1 block text-center text-lg font-semibold text-ink">
                Días de la promo
              </span>
              <p className="mb-1 text-center text-xs text-ink-soft">
                Elegí en qué días se puede usar. Si no, vale todos los días.
              </p>
              <div ref={setFieldRef(3)}>
                <DiasValidosPicker
                  modo={form.dias_modo}
                  semana={form.dias_semana}
                  fechas={form.dias_fechas}
                  onChange={(next: DiasState) =>
                    setForm((f) => ({
                      ...f,
                      dias_modo: next.modo,
                      dias_semana: next.semana,
                      dias_fechas: next.fechas,
                    }))
                  }
                />
              </div>
            </section>

            {/* PASO 5: Categoría y subcategoría */}
            <section ref={setSectionRef(4)} className={stepCls(4)}>
              <label htmlFor="category" className="mb-1 block text-center text-lg font-semibold text-ink">
                Categoría
              </label>
              <select
                id="category"
                ref={setFieldRef(4)}
                value={form.categoria_slug ?? ''}
                onChange={(e) => {
                  const next = e.target.value || null;
                  setForm((f) => ({
                    ...f,
                    categoria_slug: next,
                    subcategoria_slug: f.categoria_slug === next ? f.subcategoria_slug : null,
                  }));
                }}
                className="input-field"
              >
                <option value="">Elegí una categoría</option>
                {catalog.map((g) => (
                  <option key={g.slug} value={g.slug}>
                    {g.name}
                  </option>
                ))}
              </select>

              <label htmlFor="subcategory" className="mb-1 mt-4 block text-center text-sm font-semibold text-ink">
                Subcategoría
              </label>
              <select
                id="subcategory"
                value={form.subcategoria_slug ?? ''}
                onChange={(e) => update('subcategoria_slug', e.target.value || null)}
                disabled={!selectedGroup}
                className="input-field disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="">
                  {selectedGroup ? 'Elegí una subcategoría' : 'Elegí primero una categoría'}
                </option>
                {selectedGroup?.types.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.name}
                  </option>
                ))}
              </select>

              {selectedGroup && selectedType && (
                <p className="mt-2 text-center text-sm text-ink-soft">
                  En el buscador se muestra en <strong>{selectedGroup.name} › {selectedType.name}</strong>
                </p>
              )}
              {(!form.categoria_slug || !form.subcategoria_slug) && (
                <p className="mt-1 text-xs text-red-600">
                  Elegí una categoría y una subcategoría para publicar la promo.
                </p>
              )}
            </section>

            {/* PASO 6: Precio */}
            <section ref={setSectionRef(5)} className={stepCls(5)}>
              <label htmlFor="precio" className="mb-1 block text-center text-lg font-semibold text-ink">
                Precio
              </label>
              <input
                id="precio"
                ref={setFieldRef(5)}
                type="number"
                min={0}
                value={form.precio}
                onChange={(e) => update('precio', e.target.value)}
                className="input-field"
                placeholder="Ej: 14900"
              />
              <p className="text-xs text-ink-soft">Si no lo cargás, la promo se muestra sin precio.</p>

              <label htmlFor="precio_anterior" className="mb-1 mt-4 block text-center text-sm font-semibold text-ink-soft">
                Precio anterior <span className="font-normal">(opcional)</span>
              </label>
              <input
                id="precio_anterior"
                type="number"
                min={0}
                value={form.precio_anterior}
                onChange={(e) => update('precio_anterior', e.target.value)}
                className="input-field"
                placeholder="Ej: 19900"
              />
              <p className="text-xs text-ink-soft">Se muestra tachado arriba del precio actual.</p>
            </section>

            {/* PASO 7: Tipo de oferta */}
            <section ref={setSectionRef(6)} className={stepCls(6)}>
              <label htmlFor="oferta" className="mb-1 block text-center text-lg font-semibold text-ink">
                Tipo de oferta
              </label>
              <select
                id="oferta"
                ref={setFieldRef(6)}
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

            {/* PASO 8: Visibilidad y filtros */}
            <section ref={setSectionRef(7)} className={stepCls(7)}>
              <h2 className="mb-1 text-center text-lg font-semibold text-ink">
                ¿Dónde y cómo se puede usar?
              </h2>
              <p className="mb-1 text-center text-xs text-ink-soft">
                Esto define en qué secciones de la home aparece tu promo.
              </p>

              {/* Exclusiva */}
              <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-card border border-sand-300 bg-sand-100 p-3">
                <input
                  type="checkbox"
                  checked={form.exclusiva}
                  onChange={(e) => update('exclusiva', e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
                />
                <span>
                  <span className="block text-sm font-semibold text-ink">Es exclusiva</span>
                  <span className="block text-xs text-ink-soft">
                    Solo se muestra en PromosApp, no la encuentra en otro lado.
                  </span>
                </span>
              </label>

              {/* Canal */}
              <fieldset className="mt-5">
                <legend className="text-sm font-semibold text-ink">Se puede redimir</legend>
                {comercioOnline ? (
                  // Un comercio sin dirección no tiene local: la única opción
                  // legal es online y la base la rechaza si se manda otra.
                  <p className="mt-2 rounded-card border border-sand-300 bg-sand-100 p-3 text-sm text-ink-soft">
                    Tu comercio es online, así que esta promo solo se puede redimir online.
                  </p>
                ) : (
                  <div className="mt-2 flex flex-col gap-2">
                    {CANALES.map((c) => (
                      <label
                        key={c.value}
                        className="flex cursor-pointer items-start gap-3 rounded-card border border-sand-300 bg-sand-100 p-3"
                      >
                        <input
                          type="radio"
                          name="canal"
                          value={c.value}
                          checked={form.canal === c.value}
                          onChange={() => update('canal', c.value)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
                        />
                        <span>
                          <span className="block text-sm font-semibold text-ink">{c.label}</span>
                          <span className="block text-xs text-ink-soft">{c.hint}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>

              {/* Medios de pago */}
              <fieldset className="mt-5">
                <legend className="text-sm font-semibold text-ink">Medios de pago</legend>
                <p className="text-xs text-ink-soft">Podés marcar más de uno.</p>
                <div className="mt-2 flex flex-col gap-2">
                  {MEDIOS_PAGO.map((m) => (
                    <label
                      key={m.value}
                      className="flex cursor-pointer items-center gap-3 rounded-card border border-sand-300 bg-sand-100 p-3"
                    >
                      <input
                        type="checkbox"
                        checked={form.filtros_manuales.includes(m.value)}
                        onChange={() => toggleFiltroManual(m.value)}
                        className="h-4 w-4 shrink-0 accent-brand"
                      />
                      <span className="text-sm font-semibold text-ink">{m.label}</span>
                    </label>
                  ))}
                </div>
                {!form.filtros_manuales.length && (
                  <p className="mt-2 text-xs text-ink-soft">
                    Sin marcar ninguno, la promo no aparece en los filtros de pago.
                  </p>
                )}
              </fieldset>
            </section>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-3 border-t border-sand-200 pt-4 sm:flex-nowrap">
            <div className="order-1 flex w-full items-center justify-center gap-1.5 sm:order-2 sm:w-auto sm:flex-1">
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

            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="order-2 shrink-0 text-sm font-medium text-ink-soft transition-colors hover:text-brand sm:order-1"
              >
                ← Anterior
              </button>
            )}

            {step < STEP_COUNT - 1 ? (
              <button type="button" onClick={nextStep} className="btn-primary order-3 ml-auto shrink-0">
                Siguiente →
              </button>
            ) : promoId ? (
              hasCategoryPair && form.image_url ? (
                <a href={`/checkout?promo=${promoId}`} className="btn-primary order-3 ml-auto shrink-0">
                  {published ? 'Aplicar cambios' : 'Continuar a publicar →'}
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  title={
                    !form.image_url
                      ? 'Subí una imagen antes de publicar'
                      : !form.categoria_slug
                        ? 'Elegí una categoría antes de publicar'
                        : 'Elegí una subcategoría antes de publicar'
                  }
                  className="btn-primary order-3 ml-auto shrink-0"
                >
                  {!form.image_url
                    ? 'Falta la imagen'
                    : !form.categoria_slug
                      ? 'Falta la categoría'
                      : 'Falta la subcategoría'}
                </button>
              )
            ) : (
              <button type="button" disabled className="btn-primary order-3 ml-auto shrink-0">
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

      {cropFile && (
        <ImageCropper
          file={cropFile}
          aspect={PROMO_IMAGE_ASPECT}
          onCancel={() => setCropFile(null)}
          onConfirm={(blob) => {
            setCropFile(null);
            uploadBlob(blob);
          }}
        />
      )}
    </div>
  );
}
