import { useEffect, useMemo, useState } from 'react';
import {
  DURATION_LABELS,
  activePromosLimitMessage,
  maxActivePromos,
  priceCart,
  resolveUpsellDates,
  upsellDaily,
  type Duration,
  type CartItemInput,
  type DateBlock,
  type PriceCatalog,
  DEFAULT_CATALOG,
} from '../lib/pricing';
import DateCalendar from './DateCalendar';
import InfoTip from './InfoTip';

interface DraftPromo {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio: number | null;
  image_url: string | null;
  estado: string;
}

interface SellerInfo {
  id: string;
  is_pro: boolean;
  pro_active_until: string | null;
}

interface Limites {
  max_activas: number;
  activas: number;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

export default function CheckoutCart({ initialPromoId }: { initialPromoId?: string }) {
  const [seller, setSeller] = useState<SellerInfo | null>(null);
  const [limites, setLimites] = useState<Limites | null>(null);
  const [drafts, setDrafts] = useState<DraftPromo[]>([]);
  const [catalog, setCatalog] = useState<PriceCatalog>(DEFAULT_CATALOG);
  const [cart, setCart] = useState<Record<string, CartItemInput>>({});
  const [addingId, setAddingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cupos, setCupos] = useState<
    Record<
      string,
      { destacadas: number; instagram: number; destacar_promos?: string[]; instagram_promos?: string[] }
    >
  >({});
  const [cupoWarning, setCupoWarning] = useState<string | null>(null);

  const REPUBLISHABLE = ['DRAFT', 'FINISHED'];

  useEffect(() => {
    fetch('/api/seller/promos')
      .then((r) => r.json())
      .then((data) => {
        setSeller(data.seller ?? null);
        setCatalog(data?.pricing?.catalog ?? DEFAULT_CATALOG);
        setLimites(data?.limites ?? null);
        const draftPromos = (data.promos ?? []).filter((p: any) => REPUBLISHABLE.includes(p.estado));
        setDrafts(draftPromos);

        if (initialPromoId && draftPromos.some((p: DraftPromo) => p.id === initialPromoId)) {
          setCart({
            [initialPromoId]: {
              promo_id: initialPromoId,
              duration: '1d',
              blocks: [],
              highlight_home: false,
              highlight_instagram: false,
              highlight_home_dates: [],
              highlight_instagram_dates: [],
            },
          });
        }
      })
      .finally(() => setLoading(false));
  }, [initialPromoId]);

  const cartItems = Object.values(cart);

  // Días publicados en todo el carrito: son los únicos para los que la UI puede
  // ofrecer "Destacar"/"Instagram", así que alcanza con consultar esos cupos.
  const cupoDates = useMemo(
    () => [...new Set(cartItems.flatMap((i) => i.blocks.flatMap((b) => b.dates)))].sort(),
    [cartItems],
  );
  const cuposKey = cupoDates.join(',');

  useEffect(() => {
    if (!cuposKey) {
      setCupos({});
      return;
    }
    let cancelled = false;
    fetch(`/api/checkout/cupos?fechas=${cuposKey}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setCupos(data.cupos ?? {});
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [cuposKey]);

  const pricing = useMemo(
    () => priceCart(cartItems, catalog, seller?.is_pro ?? false),
    [cartItems, seller?.is_pro, catalog],
  );

  const availableToAdd = drafts.filter((d) => !(d.id in cart));

  // Cupo de promos activas del plan: 5 en Inicial, 10 en Pro. `limites` lo manda
  // el servidor; si no viniera, se cae al límite del plan. El backend valida lo
  // mismo al publicar (create-preference / activate-free / webhook).
  const isPro = seller?.is_pro ?? false;
  const maxActivas = limites?.max_activas ?? maxActivePromos(isPro);
  const activas = limites?.activas ?? 0;
  const cuposLibres = Math.max(0, maxActivas - activas);
  const excedeElLimite = cartItems.length > cuposLibres;
  const cartelSinCupo = cuposLibres === 0;

  function addToCart(id: string) {
    if (!id) return;
    if (cartItems.length >= cuposLibres) {
      setErrorMsg(cartelSinCupo ? activePromosLimitMessage(maxActivas, isPro) : `Solo te quedan ${cuposLibres} publicación(es) por activar.`);
      return;
    }
    setCart((prev) => ({
      ...prev,
      [id]: { promo_id: id, duration: '1d', blocks: [], highlight_home: false, highlight_instagram: false, highlight_home_dates: [], highlight_instagram_dates: [] },
    }));
    setErrorMsg(null);
    setAddingId('');
  }

  function removeFromCart(id: string) {
    setCart((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  function updateItem(id: string, patch: Partial<CartItemInput>) {
    setCart((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  function updateBlocks(id: string, blocks: DateBlock[]) {
    setCart((prev) => {
      const item = prev[id];
      const allDates = [...new Set(blocks.flatMap((b) => b.dates))].sort();
      return {
        ...prev,
        [id]: {
          ...item,
          blocks,
          // Misma regla que el backend: si el adicional está activo y no quedó
          // ningún día elegido, se cobran todos los días publicados.
          highlight_home_dates: resolveUpsellDates(item.highlight_home, item.highlight_home_dates, allDates),
          highlight_instagram_dates: resolveUpsellDates(
            item.highlight_instagram,
            item.highlight_instagram_dates,
            allDates,
          ),
        },
      };
    });
  }

  function updateDuration(id: string, duration: Duration) {
    setCart((prev) => ({ ...prev, [id]: { ...prev[id], duration } }));
  }

  // Un día está bloqueado para un adicional si no hay cupo global (solo Destacar
  // en Inicio tiene tope diario; Instagram llega con `CUPO_INSTAGRAM_SIN_TOPE`) o
  // si el propio comercio ya lo tiene tomado en otra promo: publicada (lo informa
  // el servidor) o elegida en otro item del carrito.
  function bloqueadoPorComercio(promoId: string, fecha: string, tipo: 'destacar' | 'instagram'): boolean {
    const ocupantes =
      (tipo === 'destacar' ? cupos[fecha]?.destacar_promos : cupos[fecha]?.instagram_promos) ?? [];
    if (ocupantes.some((pid) => pid !== promoId)) return true;
    for (const [otroId, otro] of Object.entries(cart)) {
      if (otroId === promoId) continue;
      const fechas = tipo === 'destacar' ? otro.highlight_home_dates : otro.highlight_instagram_dates;
      if ((fechas ?? []).includes(fecha)) return true;
    }
    return false;
  }

  function diaBloqueado(promoId: string, fecha: string, tipo: 'destacar' | 'instagram'): boolean {
    const cupo = tipo === 'destacar' ? cupos[fecha]?.destacadas : cupos[fecha]?.instagram;
    if ((cupo ?? 10) <= 0) return true;
    return bloqueadoPorComercio(promoId, fecha, tipo);
  }

  const hasItems = cartItems.length > 0;
  const allHaveDates = cartItems.every((item) => item.blocks.length > 0);

  async function handleFinalize() {
    if (excedeElLimite) {
      setErrorMsg(activePromosLimitMessage(maxActivas, isPro));
      return;
    }
    if (!allHaveDates) {
      setErrorMsg('Seleccioná al menos un día de publicación para cada promo.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const endpoint = pricing.total === 0 ? '/api/checkout/activate-free' : '/api/checkout/create-preference';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'promos', items: cartItems }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'No se pudo procesar el pedido');

      if (data.init_point) {
        window.location.href = data.init_point;
      } else {
        window.location.href = '/seller/dashboard';
      }
    } catch (err: any) {
      setErrorMsg(err.message);
      setSubmitting(false);
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-3xl px-4 py-10 text-ink-soft">Cargando…</div>;
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <a href="/seller/dashboard" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-soft hover:text-brand-dark">
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Volver
      </a>
      <h1 className="mb-1 font-display text-2xl font-bold">Finalizar publicación</h1>
      <p className="mb-6 text-sm text-ink-soft">
        Revisá los detalles de tu promoción y elegí las opciones de publicación.
      </p>

      {/* Aviso de cupo: se muestra siempre que queden pocas publicaciones
          libres, y en rojo cuando el carrito ya no entra en el plan. */}
      {!isPro && (cartelSinCupo || excedeElLimite) && (
        <div className="mb-4 rounded-card border border-red-200 bg-red-50 p-4">
          <p className="text-sm font-medium text-red-800">{activePromosLimitMessage(maxActivas, isPro)}</p>
          <p className="mt-1 text-sm text-red-700">
            {excedeElLimite && cartItems.length > cuposLibres
              ? `Sacá ${cartItems.length - cuposLibres} publicación(es) del carrito para poder publicar.`
              : 'Finalizá o borrá una de tus publicaciones activas para liberar un lugar.'}
          </p>
          <a href="/seller/plan-pro" className="btn-primary mt-3 inline-block">
            Conocer Plan Pro
          </a>
        </div>
      )}

      {!isPro && !cartelSinCupo && !excedeElLimite && cuposLibres <= 2 && (
        <p className="mb-4 rounded-card border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          Te queda{cuposLibres === 1 ? '' : 'n'} {cuposLibres} publicación
          {cuposLibres === 1 ? '' : 'es'} activa{cuposLibres === 1 ? '' : 's'} más en el Plan Inicial (máx. {maxActivas}).
        </p>
      )}

      {cartItems.length === 0 && (
        <p className="text-sm text-ink-soft">Agregá al menos una publicación para continuar.</p>
      )}

      <div className="flex flex-col gap-4">
        {Object.keys(cart).map((id) => {
          const draft = drafts.find((d) => d.id === id);
          const item = cart[id];
          const priced = pricing.items.find((p) => p.promo_id === id);
          return (
            <div key={id} className="card p-5">
              <div className="mb-4 flex items-start gap-4">
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-card bg-sand-200">
                  {draft?.image_url && (
                    <img src={draft.image_url} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-display text-lg font-bold">{draft?.nombre ?? 'Publicación'}</h2>
                    <button
                      onClick={() => removeFromCart(id)}
                      className="text-sm text-ink-soft hover:text-brand-dark"
                    >
                      Quitar
                    </button>
                  </div>
                  {draft?.estado === 'FINISHED' && (
                    <span className="mt-1 inline-block rounded-full bg-sand-200 px-2 py-0.5 text-xs font-medium text-ink-soft">
                      Finalizada — se vuelve a publicar
                    </span>
                  )}
                  {draft?.descripcion && (
                    <p className="mt-1 text-sm text-ink-soft line-clamp-2">{draft.descripcion}</p>
                  )}
                  {draft?.precio != null && (
                    <p className="mt-2 font-display text-xl font-bold text-brand">{fmt(draft.precio)}</p>
                  )}
                </div>
              </div>

              <DateCalendar
                blocks={item.blocks}
                onBlocksChange={(blocks) => updateBlocks(id, blocks)}
                selectedDuration={item.duration}
                onDurationChange={(d) => updateDuration(id, d)}
                isPro={isPro}
                catalog={catalog}
              >
                <div className="mb-3">
                  <p className="mb-2 text-xs font-medium text-ink-soft">Opciones adicionales</p>
                  <div className="grid grid-cols-2 gap-2">
                    <label
                      className={`cursor-pointer rounded-card border p-2 text-center text-xs transition-colors ${
                        item.highlight_home ? 'border-brand bg-brand-light/40' : 'border-sand-300 hover:border-brand/50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={item.highlight_home}
                        onChange={(e) => {
                          if (!e.target.checked) {
                            updateItem(id, { highlight_home: false, highlight_home_dates: [] });
                            return;
                          }
                          // No se preseleccionan los días sin cupo ni los que el
                          // comercio ya tiene tomados: quedan en gris y el aviso
                          // salta si el vendedor los intenta elegir.
                          const available = [...new Set(item.blocks.flatMap((b) => b.dates))]
                            .filter((d) => !diaBloqueado(id, d, 'destacar'))
                            .sort();
                          if (available.length === 0) {
                            setCupoWarning('Ninguno de los días elegidos tiene lugar para Destacar en Inicio.');
                            return;
                          }
                          updateItem(id, { highlight_home: true, highlight_home_dates: available });
                        }}
                        className="sr-only"
                      />
                      <span className="flex items-center justify-center gap-1 text-sm font-medium text-brand">
                        Destacar en Inicio
                        <InfoTip label="Qué es Destacar en Inicio">
                          Tu promo se muestra destacada en las secciones de la home durante los días que elijas.
                        </InfoTip>
                      </span>
                      <span className="block">
                        {/* Si ya es Pro, este precio ES el de Pro: va con el gradiente. */}
                        <span
                          className={
                            isPro
                              ? 'gradiente-pro-texto text-xs font-semibold'
                              : 'text-ink-soft text-xs'
                          }
                        >
                          +{fmt(upsellDaily(catalog, 'destacar', isPro))}/día
                        </span>
                        {!isPro && (
                          <span className="gradiente-pro-texto block text-xs font-semibold">
                            {fmt(upsellDaily(catalog, 'destacar', true))}/día con Pro
                          </span>
                        )}
                      </span>
                    </label>
                    <label
                      className={`cursor-pointer rounded-card border p-2 text-center text-xs transition-colors ${
                        item.highlight_instagram ? 'border-brand bg-brand-light/40' : 'border-sand-300 hover:border-brand/50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={item.highlight_instagram}
                        onChange={(e) => {
                          if (!e.target.checked) {
                            updateItem(id, { highlight_instagram: false, highlight_instagram_dates: [] });
                            return;
                          }
                          const available = [...new Set(item.blocks.flatMap((b) => b.dates))]
                            .filter((d) => !diaBloqueado(id, d, 'instagram'))
                            .sort();
                          if (available.length === 0) {
                            setCupoWarning('Ninguno de los días elegidos tiene lugar para Publicar en Instagram.');
                            return;
                          }
                          updateItem(id, { highlight_instagram: true, highlight_instagram_dates: available });
                        }}
                        className="sr-only"
                      />
                      <span className="flex items-center justify-center gap-1 text-sm font-medium text-brand">
                        Publicar en Instagram
                        <InfoTip label="Qué es Publicar en Instagram">
                          Publicamos tu promo en el Instagram de PromosApp durante los días que elijas.
                        </InfoTip>
                      </span>
                      <span className="block">
                        <span className={isPro ? 'gradiente-pro-texto text-xs font-semibold' : 'text-ink-soft text-xs'}>
                          +{fmt(upsellDaily(catalog, 'instagram', isPro))}/día
                        </span>
                        {!isPro && (
                          <span className="gradiente-pro-texto block text-xs font-semibold">
                            {fmt(upsellDaily(catalog, 'instagram', true))}/día con Pro
                          </span>
                        )}
                      </span>
                    </label>
                  </div>
                  <p className="mt-2 text-xs text-ink-soft">
                    Cupo diario limitado: hasta 10 promos para Destacar en Inicio. Instagram no tiene tope
                    diario (una promo por comercio y día).
                  </p>
                  {item.highlight_home && priced && priced.available_dates.length > 0 && (
                    <div className="mt-2 rounded-card border border-sand-300 p-2">
                      <p className="mb-1 text-xs font-medium text-ink-soft">
                        Días para Destacar en Inicio ({item.highlight_home_dates.length} de {priced.available_dates.length})
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {priced.available_dates.map((d) => {
                            const dt = new Date(d + 'T12:00:00');
                            const label = `${dt.getDate()}/${dt.getMonth() + 1}`;
                            const selected = (item.highlight_home_dates ?? []).includes(d);
                            const sinCupo = diaBloqueado(id, d, 'destacar');
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={() => {
                                  if (sinCupo && !selected) {
                                    setCupoWarning(`No queda cupo para Destacar en Inicio el ${label}. Elegí otro día.`);
                                    return;
                                  }
                                  setCupoWarning(null);
                                  const current = new Set(item.highlight_home_dates ?? []);
                                  if (selected) current.delete(d);
                                  else current.add(d);
                                  updateItem(id, { highlight_home_dates: [...current].sort() });
                                }}
                                className={`rounded-full px-2 py-0.5 text-xs border ${
                                  selected
                                    ? 'border-brand bg-brand text-white'
                                    : sinCupo
                                      ? 'cursor-not-allowed border-sand-200 bg-sand-100 text-sand-400'
                                      : 'border-sand-300 hover:border-brand/50'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                  {item.highlight_instagram && priced && priced.available_dates.length > 0 && (
                    <div className="mt-2 rounded-card border border-sand-300 p-2">
                      <p className="mb-1 text-xs font-medium text-ink-soft">
                        Días para Publicar en Instagram ({item.highlight_instagram_dates.length} de {priced.available_dates.length})
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {priced.available_dates.map((d) => {
                            const dt = new Date(d + 'T12:00:00');
                            const label = `${dt.getDate()}/${dt.getMonth() + 1}`;
                            const selected = (item.highlight_instagram_dates ?? []).includes(d);
                            const sinCupo = diaBloqueado(id, d, 'instagram');
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={() => {
                                  if (sinCupo && !selected) {
                                    setCupoWarning(
                                      `Ya tenés una promo publicando en Instagram el ${label}. Solo se permite una por comercio y día.`,
                                    );
                                    return;
                                  }
                                  setCupoWarning(null);
                                  const current = new Set(item.highlight_instagram_dates ?? []);
                                  if (selected) current.delete(d);
                                  else current.add(d);
                                  updateItem(id, { highlight_instagram_dates: [...current].sort() });
                                }}
                                className={`rounded-full px-2 py-0.5 text-xs border ${
                                  selected
                                    ? 'border-brand bg-brand text-white'
                                    : sinCupo
                                      ? 'cursor-not-allowed border-sand-200 bg-sand-100 text-sand-400'
                                      : 'border-sand-300 hover:border-brand/50'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                  {cupoWarning && <p className="mt-2 text-xs text-brand-dark">{cupoWarning}</p>}
                </div>
              </DateCalendar>
            </div>
          );
        })}

        {/* Con el cupo lleno no tiene sentido ofrecer agregar más: el aviso de arriba
            ya explica cómo liberar un lugar. */}
        {availableToAdd.length > 0 && cartItems.length < cuposLibres && (
          <div className="flex items-center gap-2">
            <select
              value={addingId}
              onChange={(e) => setAddingId(e.target.value)}
              className="input-field flex-1"
            >
              <option value="">+ Agregar otra publicación al carrito…</option>
              {availableToAdd.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                </option>
              ))}
            </select>
            <button onClick={() => addToCart(addingId)} className="btn-secondary shrink-0">
              Agregar
            </button>
          </div>
        )}

        {hasItems && (
          <div className="card p-5">
            <h3 className="mb-3 font-display text-lg font-bold">Resumen de la orden</h3>
            <div className="flex flex-col gap-2">
              {pricing.items.map((item) => {
                const draft = drafts.find((d) => d.id === item.promo_id);
                const blocksLabel = item.block_prices
                  .map((b) => {
                    const dates = b.fechas.map((d) => {
                      const dt = new Date(d + 'T12:00:00');
                      return `${dt.getDate()}/${dt.getMonth() + 1}`;
                    }).join(', ');
                    return `${b.dias} ${b.dias === 1 ? 'día' : 'días'} (${dates})`;
                  })
                  .join(' + ');
                return (
                  <div key={item.promo_id} className="flex justify-between gap-3 text-sm">
                    <span className="text-ink-soft">
                      {draft?.nombre ?? 'Publicación'} — {blocksLabel}
                      {item.base_price > 0 && (
                        <span className="block text-xs">
                          {item.block_prices.map((b) => `${b.dias} × ${fmt(b.precio_unitario)}`).join(' + ')}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0">{item.base_price === 0 ? 'Gratis' : fmt(item.base_price)}</span>
                  </div>
                );
              })}

              {pricing.items.some((i) => i.upsell_price > 0) && (
                <>
                  <div className="my-2 border-t border-sand-200" />
                  {pricing.items
                    .filter((i) => i.upsell_price > 0)
                    .map((item) => {
                      const draft = drafts.find((d) => d.id === item.promo_id);
                      const parts = [
                        item.home_cost > 0
                          ? `Destacar ${item.highlight_home_dates.length} × ${fmt(item.home_unit_price)}`
                          : '',
                        item.instagram_cost > 0
                          ? `Instagram ${item.highlight_instagram_dates.length} × ${fmt(item.instagram_unit_price)}`
                          : '',
                      ].filter(Boolean);
                      return (
                        <div key={`upsell-${item.promo_id}`} className="flex justify-between gap-3 text-sm">
                          <span className="text-ink-soft">
                            {draft?.nombre} — {parts.join(' + ')}
                          </span>
                          <span className="shrink-0">{fmt(item.upsell_price)}</span>
                        </div>
                      );
                    })}
                </>
              )}

              {pricing.discount > 0 && (
                <div className="flex justify-between text-sm text-moss">
                  <span>Descuento por combinar publicaciones</span>
                  <span>-{fmt(pricing.discount)}</span>
                </div>
              )}

              <div className="my-2 border-t border-sand-300" />
              <div className="flex justify-between font-display text-xl font-bold">
                <span>Total</span>
                <span>{pricing.total === 0 ? 'Gratis' : fmt(pricing.total)}</span>
              </div>
            </div>

            {errorMsg && <p className="mt-3 text-sm text-brand-dark">{errorMsg}</p>}
            <button
              onClick={handleFinalize}
              disabled={submitting || !allHaveDates || excedeElLimite}
              className="btn-primary mt-5 w-full"
            >
              {submitting ? 'Procesando…' : pricing.total === 0 ? 'Publicar gratis' : 'Proceder al pago'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
