import { createHmac } from 'node:crypto';
import { getPaymentClient, getPreferenceClient, isTestMode } from './mercadopago';
export type Canal = 'web' | 'ios' | 'android';
export type Confirmacion = {
  id: string;
  referencia: string;
  importe: number;
  moneda: string;
  estado: 'pagada' | 'rechazada';
};
export interface Proveedor {
  contratar(factura: string, usuario: string, monto: number): Promise<{ url?: string; sku?: string }>;
  cancelar(usuario: string): Promise<void>;
  verificar(evento: Request): Promise<Confirmacion | null>;
}
const site = import.meta.env.PUBLIC_SITE_URL?.replace(/\/$/, '');
const firma = (id: string) =>
  createHmac('sha256', import.meta.env.SUPABASE_SERVICE_ROLE_KEY)
    .update('sandbox-pro:' + id)
    .digest('hex');
const sandbox: Proveedor = {
  async contratar(id, usuario, monto) {
    const result = await getPreferenceClient().create({
      body: {
        items: [
          { id, title: 'Prueba Promos Pro · un mes', quantity: 1, unit_price: monto, currency_id: 'ARS' },
        ],
        external_reference: 'pro:' + id + ':' + firma(id),
        notification_url: site + '/api/plataforma/pago?canal=web',
        back_urls: { success: site + '/ahorro', pending: site + '/ahorro', failure: site + '/pro' },
      },
    });
    const url = result.sandbox_init_point;
    if (!url || !/^https:\/\/sandbox\.mercadopago\.com\.ar\//.test(url)) throw Error('Sandbox no disponible');
    return { url };
  },
  // Checkout de un período con renovación manual. No existe débito automático en este adaptador.
  async cancelar() {},
  async verificar(req) {
    const payload = await req.json().catch(() => null);
    const paymentId = String(payload?.data?.id ?? new URL(req.url).searchParams.get('data.id') ?? '');
    if (!/^\d{1,24}$/.test(paymentId)) return null;
    const p = await getPaymentClient().get({ id: paymentId });
    const [tipo, id, sig] = String(p.external_reference).split(':');
    if (
      tipo !== 'pro' ||
      !id ||
      firma(id) !== sig ||
      String(p.id) !== paymentId ||
      !['approved', 'rejected'].includes(String(p.status))
    )
      return null;
    return {
      id,
      referencia: paymentId,
      importe: Number(p.transaction_amount),
      moneda: String(p.currency_id),
      estado: p.status === 'approved' ? 'pagada' : 'rechazada',
    };
  },
};
export const proveedores: Partial<Record<Canal, Proveedor>> = {};
if (
  import.meta.env.PROMOS_PRO_SANDBOX === 'si' &&
  isTestMode() &&
  site?.startsWith('https://') &&
  !/(^|\.)promosapp\.ar$/i.test(new URL(site).hostname)
)
  proveedores.web = sandbox;
export async function procesar(db: any, canal: Canal, evento: Request) {
  const proveedor = proveedores[canal];
  if (!proveedor) return false;
  const v = await proveedor.verificar(evento);
  if (!v || v.moneda !== 'ARS') return false;
  const { data, error } = await db.rpc('ah_pago', {
    f: v.id,
    ref: v.referencia,
    importe: v.importe,
    resultado: v.estado,
    canal,
  });
  if (error) throw error;
  if (data) return true;
  const { data: prev } = await db
    .from('ah_factura')
    .select('id')
    .eq('id', v.id)
    .eq('estado', v.estado)
    .eq('referencia', v.referencia)
    .eq('proveedor', canal)
    .maybeSingle();
  return !!prev;
}
