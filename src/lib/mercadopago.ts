import { MercadoPagoConfig, Preference, Payment } from 'mercadopago';

let client: MercadoPagoConfig | null = null;

function getClient() {
  if (!client) {
    const accessToken = import.meta.env.MP_ACCESS_TOKEN;
    if (!accessToken) {
      throw new Error(
        'Falta MP_ACCESS_TOKEN en las variables de entorno. Configuralo en .env (ver .env.example).',
      );
    }
    client = new MercadoPagoConfig({ accessToken });
  }
  return client;
}

export function getPreferenceClient() {
  return new Preference(getClient());
}

export function getPaymentClient() {
  return new Payment(getClient());
}
