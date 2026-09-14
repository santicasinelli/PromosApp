import { useEffect, useMemo, useState } from 'react';
import {
  DURATION_LABELS,
  DURATION_PRICE,
  UPSELL_DAILY_PRICE,
  GOLD_DAILY_PRICE,
  PRO_PLAN_PRICE,
  PRO_MAX_ACTIVE_PROMOS,
  priceCart,
  type Duration,
  type CartItemInput,
} from '../lib/pricing';

interface DraftPromo {
  id: string;
  title: string;
  image_url: string | null;
}

interface SellerInfo {
  id: string;
  is_pro: boolean;
  pro_active_until: string | null;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

const DURATIONS: Duration[] = ['1d', '3d', '7d'];

export default function CheckoutCart({ initialPromoId }: { initialPromoId?: string }) {
  const [tab, setTab] = useState<'sueltas' | 'pro'>('sueltas');
  const [seller, setSeller] = useState<SellerInfo | null>(null);
  const [drafts, setDrafts] = useState<DraftPromo[]>([]);
  const [cart, setCart] = useState<Record<string, CartItemInput>>({});
  const [addingId, setAddingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/seller/promos')
      .then((r) => r.json())
      .then((data) => {
        setSeller(data.seller ?? null);
        const draftPromos = (data.promos ?? []).filter((p: any) => p.status === 'draft');
        setDrafts(draftPromos);

        if (initialPromoId && draftPromos.some((p: DraftPromo) => p.id === initialPromoId)) {
          setCart({
            [initialPromoId]: {
              promo_id: initialPromoId,
              duration: '1d',
              highlight_home: false,
              highlight_instagram: false,
              is_gold: false,
            },
          });
        }
      })
      .finally(() => setLoading(false));
  }, [initialPromoId]);

  const cartItems = Object.values(cart);
  const pricing = useMemo(
    () => priceCart(cartItems, seller?.is_pro ?? false),
    [cartItems, seller?.is_pro],
  );

  const availableToAdd = drafts.filter((d) => !(d.id in cart));

  function addToCart(id: string) {
    if (!id) return;
    setCart((prev) => ({
      ...prev,
      [id]: { promo_id: id, duration: '1d', highlight_home: false, highlight_instagram: false, is_gold: false },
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

  async function handleFinalize() {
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

  async function handleSubscribe() {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/checkout/create-preference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'subscription' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'No se pudo iniciar la suscripción');
      window.location.href = data.init_point;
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
      <h1 className="mb-1 font-display text-2xl font-bold">Finalizar publicación</h1>
      <p className="mb-6 text-sm text-ink-soft">Elegí cómo querés publicar tus promociones.</p>

      <div className="mb-6 flex gap-1 border-b border-sand-300">
        <button
          onClick={() => setTab('sueltas')}
          className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === 'sueltas' ? 'border-brand text-brand' : 'border-transparent text-ink-soft'}`}
        >
          Promos Sueltas
        </button>
        <button
          onClick={() => setTab('pro')}
          className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === 'pro' ? 'border-brand text-brand' : 'border-transparent text-ink-soft'}`}
        >
          Plan Pro
        </button>
      </div>

      {tab === 'sueltas' ? (
        <div className="flex flex-col gap-4">
          {seller?.is_pro && (
            <p className="rounded-card bg-moss-light px-4 py-2.5 text-sm text-moss">
              Tenés Plan Pro activo: publicar no tiene costo (salvo que elijas upsells).
            </p>
          )}

          {cartItems.length === 0 && (
            <p className="text-sm text-ink-soft">Agregá al menos una publicación para continuar.</p>
          )}

          {Object.keys(cart).map((id) => {
            const draft = drafts.find((d) => d.id === id);
            const item = cart[id];
            return (
              <div key={id} className="card p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-card bg-sand-200">
                      {draft?.image_url && (
                        <img src={draft.image_url} alt="" className="h-full w-full object-cover" />
                      )}
                    </div>
                    <p className="font-medium">{draft?.title ?? 'Publicación'}</p>
                  </div>
                  <button
                    onClick={() => removeFromCart(id)}
                    className="text-sm text-ink-soft hover:text-brand-dark"
                  >
                    Quitar
                  </button>
                </div>

                <p className="mb-1.5 text-sm font-medium">Duración</p>
                <div className="mb-3 grid grid-cols-3 gap-2">
                  {DURATIONS.map((d) => (
                    <label
                      key={d}
                      className={`cursor-pointer rounded-card border p-2 text-center text-sm ${
                        item.duration === d ? 'border-brand bg-brand-light/40' : 'border-sand-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`duration-${id}`}
                        className="sr-only"
                        checked={item.duration === d}
                        onChange={() => updateItem(id, { duration: d })}
                      />
                      <span className="block font-medium">{DURATION_LABELS[d]}</span>
                      <span className="block text-ink-soft">
                        {seller?.is_pro ? 'Gratis' : fmt(DURATION_PRICE[d])}
                      </span>
                    </label>
                  ))}
                </div>

                <p className="mb-1.5 text-sm font-medium">Upsells</p>
                <div className="flex flex-col gap-1.5 text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={item.highlight_home}
                      disabled={item.is_gold}
                      onChange={(e) => updateItem(id, { highlight_home: e.target.checked })}
                    />
                    Destacar Inicio (+{fmt(UPSELL_DAILY_PRICE)}/día)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={item.highlight_instagram}
                      disabled={item.is_gold}
                      onChange={(e) => updateItem(id, { highlight_instagram: e.target.checked })}
                    />
                    Instagram (+{fmt(UPSELL_DAILY_PRICE)}/día)
                  </label>
                  <label className="flex items-center gap-2 font-medium text-mustard-dark">
                    <input
                      type="checkbox"
                      checked={item.is_gold}
                      onChange={(e) =>
                        updateItem(id, {
                          is_gold: e.target.checked,
                          highlight_home: e.target.checked ? false : item.highlight_home,
                          highlight_instagram: e.target.checked ? false : item.highlight_instagram,
                        })
                      }
                    />
                    Promo GOLD — Destacar Inicio + Instagram (+{fmt(GOLD_DAILY_PRICE)}/día)
                  </label>
                </div>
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
                    {d.title}
                  </option>
                ))}
              </select>
              <button onClick={() => addToCart(addingId)} className="btn-secondary shrink-0">
                Agregar
              </button>
            </div>
          )}

          {cartItems.length > 0 && (
            <div className="card p-4">
              <div className="flex justify-between text-sm text-ink-soft">
                <span>Subtotal</span>
                <span>{fmt(pricing.subtotal)}</span>
              </div>
              {pricing.discount > 0 && (
                <div className="flex justify-between text-sm text-moss">
                  <span>Descuento por combinar publicaciones</span>
                  <span>-{fmt(pricing.discount)}</span>
                </div>
              )}
              <div className="mt-1 flex justify-between font-display text-lg font-bold">
                <span>Total</span>
                <span>{fmt(pricing.total)}</span>
              </div>

              {errorMsg && <p className="mt-2 text-sm text-brand-dark">{errorMsg}</p>}

              <button onClick={handleFinalize} disabled={submitting} className="btn-primary mt-4 w-full">
                {submitting ? 'Procesando…' : pricing.total === 0 ? 'Publicar gratis' : 'Finalizar Compra'}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="card p-6">
          <h2 className="font-display text-xl font-bold">Plan Pro</h2>
          <p className="mt-1 text-3xl font-bold text-brand">
            {fmt(PRO_PLAN_PRICE)} <span className="text-base font-normal text-ink-soft">/ mes</span>
          </p>
          <ul className="mt-4 flex flex-col gap-1.5 text-sm text-ink-soft">
            <li>✓ Subí promos gratis, sin pasar por Mercado Pago</li>
            <li>✓ Hasta {PRO_MAX_ACTIVE_PROMOS} promos activas en simultáneo</li>
            <li>· Los upsells (Destacar Inicio / Instagram / GOLD) no están incluidos</li>
          </ul>

          {seller?.is_pro ? (
            <p className="mt-5 rounded-card bg-moss-light px-4 py-2.5 text-sm text-moss">
              Ya tenés el Plan Pro activo
              {seller.pro_active_until &&
                ` hasta el ${new Date(seller.pro_active_until).toLocaleDateString('es-AR')}`}
              . Andá a la pestaña "Promos Sueltas" para publicar tus borradores gratis.
            </p>
          ) : (
            <>
              {errorMsg && <p className="mt-3 text-sm text-brand-dark">{errorMsg}</p>}
              <button onClick={handleSubscribe} disabled={submitting} className="btn-primary mt-5 w-full">
                {submitting ? 'Procesando…' : 'Suscribirme'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
