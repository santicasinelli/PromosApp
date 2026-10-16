import { MercadoPagoConfig, Preference, Payment } from 'mercadopago';

let client: MercadoPagoConfig | null = null;
let testModeLogged = false;

/**
 * Credenciales de Mercado Pago.
 *
 * MODO PRUEBA (temporal, para terminar la integración): si `TEST_MP_ACCESS_TOKEN`
 * está seteado, el backend usa esas credenciales de sandbox y Mercado Pago
 * responde `live_mode: false`. Las credenciales reales (`MP_ACCESS_TOKEN`) nunca
 * se tocan: para volver a producción alcanza con vaciar o borrar la variable de
 * prueba (en `.env` y en las Environment Variables de Vercel).
 */
/**
 * true cuando el backend está usando las credenciales de prueba.
 *
 * No alcanza con la credencial para que el pago sea de sandbox: el comprador
 * tiene que entrar por `sandbox_init_point` (ver create-preference), si no
 * Mercado Pago marca el pago como `live_mode: true` igual.
 */
export function isTestMode(): boolean {
  return Boolean(import.meta.env.TEST_MP_ACCESS_TOKEN);
}

function getAccessToken(): string {
  const testAccessToken = import.meta.env.TEST_MP_ACCESS_TOKEN;

  if (testAccessToken) {
    if (!testModeLogged) {
      testModeLogged = true;
      console.warn(
        '[MercadoPago] Modo PRUEBA activo (TEST_MP_ACCESS_TOKEN seteado): los pagos van a sandbox (live_mode: false). Vaciá esa variable para volver a producción.',
      );
    }
    return testAccessToken;
  }

  const accessToken = import.meta.env.MP_ACCESS_TOKEN;
  if (!accessToken) {
    throw new Error(
      'Falta MP_ACCESS_TOKEN en las variables de entorno. Configuralo en .env (ver README).',
    );
  }
  return accessToken;
}

function getClient() {
  if (!client) {
    client = new MercadoPagoConfig({ accessToken: getAccessToken() });
  }
  return client;
}

export function getPreferenceClient() {
  return new Preference(getClient());
}

export function getPaymentClient() {
  return new Payment(getClient());
}
