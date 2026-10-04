import { useEffect, useMemo, useState } from 'react';
import {
  DURATION_LABELS,
  priceCart,
  type Duration,
  type CartItemInput,
  type DateBlock,
  type PriceCatalog,
  DEFAULT_CATALOG,
} from '../lib/pricing';
import DateCalendar from './DateCalendar';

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

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

export default function CheckoutCart({ initialPromoId }: { initialPromoId?: string }) {
  const [seller, setSeller] = useState<SellerInfo | null>(null);
  const [drafts, setDrafts] = useState<DraftPromo[]>([]);
  const [cart, setCart] = useState<Record<string, CartItemInput>>({});
  const [addingId, setAddingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const REPUBLISHABLE = ['DRAFT', 'FINISHED'];

  useEffect(() => {
    fetch('/api/seller/promos')
      .then((r) => r.json())
      .then((data) => {
        setSeller(data.seller ?? null);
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
  const [catalog, setCatalog] = useState<PriceCatalog | null>(null);

  useEffect(() => {
    fetch('/api/seller/promos')
      .then((r) => r.json())
      .then((data) => {
        setCatalog(data?.pricing?.catalog ?? DEFAULT_CATALOG);
      })
      .catch(() => setCatalog(DEFAULT_CATALOG));
  }, []);

  const pricing = useMemo(
    () => priceCart(cartItems, catalog ?? DEFAULT_CATALOG, seller?.is_pro ?? false),
    [cartItems, seller?.is_pro, catalog],
  );

  const availableToAdd = drafts.filter((d) => !(d.id in cart));

  function addToCart(id: string) {
    if (!id) return;
    setCart((prev) => ({
      ...prev,
      [id]: { promo_id: id, duration: '1d', blocks: [], highlight_home: false, highlight_instagram: false, highlight_home_dates: [], highlight_instagram_dates: [] },
    }));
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
          highlight_home_dates: (item.highlight_home_dates ?? []).filter((d) => allDates.includes(d)),
          highlight_instagram_dates: (item.highlight_instagram_dates ?? []).filter((d) => allDates.includes(d)),
        },
      };
    });
  }

  function updateDuration(id: string, duration: Duration) {
    setCart((prev) => ({ ...prev, [id]: { ...prev[id], duration } }));
  }

  const hasItems = cartItems.length > 0;
  const allHaveDates = cartItems.every((item) => item.blocks.length > 0);

  async function handleFinalize() {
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

      {seller?.is_pro && (
        <p className="mb-4 rounded-card bg-moss-light px-4 py-2.5 text-sm text-moss">
          Tenés Plan Pro activo: publicar no tiene costo (salvo que elijas upsells).
        </p>
      )}

      {cartItems.length === 0 && (
        <p className="text-sm text-ink-soft">Agregá al menos una publicación para continuar.</p>
      )}

      <div className="flex flex-col gap-4">
        {Object.keys(cart).map((id) => {
          const draft = drafts.find((d) => d.id === id);
          const item = cart[id];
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
                isPro={seller?.is_pro ?? false}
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
                          const available = [...new Set(item.blocks.flatMap((b) => b.dates))].sort();
                          updateItem(id, {
                            highlight_home: e.target.checked,
                            highlight_home_dates: e.target.checked ? available : [],
                          });
                        }}
                        className="sr-only"
                      />
                      <span className="block font-medium">Destacar en Inicio</span>
                      <span className="block text-ink-soft">
                      {seller?.is_pro ? (
                        <>+{fmt(catalog?.destacar_daily_pro ?? DEFAULT_CATALOG.destacar_daily_pro ?? 990)}/día (-80%)</>
                      ) : (
                        <>
                          +{fmt(catalog?.destacar_daily ?? DEFAULT_CATALOG.destacar_daily)}/día
                          <span className="block text-xs font-semibold text-blue-600">$990/día con Pro</span>
                        </>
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
                          const available = [...new Set(item.blocks.flatMap((b) => b.dates))].sort();
                          updateItem(id, {
                            highlight_instagram: e.target.checked,
                            highlight_instagram_dates: e.target.checked ? available : [],
                          });
                        }}
                        className="sr-only"
                      />
                      <span className="block font-medium">Publicar en Instagram</span>
                      <span className="block text-ink-soft">
                      {seller?.is_pro ? (
                        <>+{fmt(catalog?.instagram_daily_pro ?? DEFAULT_CATALOG.instagram_daily_pro ?? 990)}/día (-80%)</>
                      ) : (
                        <>
                          +{fmt(catalog?.instagram_daily ?? DEFAULT_CATALOG.instagram_daily)}/día
                          <span className="block text-xs font-semibold text-blue-600">$990/día con Pro</span>
                        </>
                      )}
                    </span>
                    </label>
                  </div>
                  {item.highlight_home && pricing.items.find((p) => p.promo_id === id)?.available_dates && (
                    <div className="mt-2 rounded-card border border-sand-300 p-2">
                      <p className="mb-1 text-xs font-medium text-ink-soft">Días para Destacar en Inicio</p>
                      <div className="flex flex-wrap gap-1">
                        {pricing.items
                          .find((p) => p.promo_id === id)
                          ?.available_dates.map((d) => {
                            const dt = new Date(d + 'T12:00:00');
                            const label = `${dt.getDate()}/${dt.getMonth() + 1}`;
                            const selected = (item.highlight_home_dates ?? []).includes(d);
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={() => {
                                  const current = new Set(item.highlight_home_dates ?? []);
                                  if (selected) current.delete(d);
                                  else current.add(d);
                                  updateItem(id, { highlight_home_dates: [...current].sort() });
                                }}
                                className={`rounded-full px-2 py-0.5 text-xs border ${
                                  selected ? 'border-brand bg-brand text-white' : 'border-sand-300 hover:border-brand/50'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                  {item.highlight_instagram && pricing.items.find((p) => p.promo_id === id)?.available_dates && (
                    <div className="mt-2 rounded-card border border-sand-300 p-2">
                      <p className="mb-1 text-xs font-medium text-ink-soft">Días para Publicar en Instagram</p>
                      <div className="flex flex-wrap gap-1">
                        {pricing.items
                          .find((p) => p.promo_id === id)
                          ?.available_dates.map((d) => {
                            const dt = new Date(d + 'T12:00:00');
                            const label = `${dt.getDate()}/${dt.getMonth() + 1}`;
                            const selected = (item.highlight_instagram_dates ?? []).includes(d);
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={() => {
                                  const current = new Set(item.highlight_instagram_dates ?? []);
                                  if (selected) current.delete(d);
                                  else current.add(d);
                                  updateItem(id, { highlight_instagram_dates: [...current].sort() });
                                }}
                                className={`rounded-full px-2 py-0.5 text-xs border ${
                                  selected ? 'border-brand bg-brand text-white' : 'border-sand-300 hover:border-brand/50'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              </DateCalendar>
            </div>
          );
        })}

        {availableToAdd.length > 0 && (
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
                const totalDays = item.total_days;
                const blocksLabel = item.blocks
                  .map((b) => {
                    const dates = b.dates.map((d) => {
                      const dt = new Date(d + 'T12:00:00');
                      return `${dt.getDate()}/${dt.getMonth() + 1}`;
                    }).join(', ');
                    return `${b.duration === '1d' ? '1d' : b.duration === '3d' ? '3d' : '7d'} (${dates})`;
                  })
                  .join(' + ');
                return (
                  <div key={item.promo_id} className="flex justify-between text-sm">
                    <span className="text-ink-soft">{draft?.nombre ?? 'Publicación'} — {blocksLabel}</span>
                    <span>{item.base_price === 0 ? 'Gratis' : fmt(item.base_price)}</span>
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
                      return (
                        <div key={`upsell-${item.promo_id}`} className="flex justify-between text-sm">
                          <span className="text-ink-soft">
                            {draft?.nombre} — upsells ({item.total_days} días)
                          </span>
                          <span>{fmt(item.upsell_price)}</span>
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

            <button onClick={handleFinalize} disabled={submitting || !allHaveDates} className="btn-primary mt-5 w-full">
              {submitting ? 'Procesando…' : pricing.total === 0 ? 'Publicar gratis' : 'Proceder al pago'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
