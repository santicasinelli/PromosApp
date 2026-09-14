import { Preference, Payment, MercadoPagoConfig } from 'mercadopago';

let client = null;
function getClient() {
  if (!client) {
    const accessToken = "APP_USR-2052834484472548-091322-6f94fd26ff6e1279a0bf13062357b0dc-3599170448";
    client = new MercadoPagoConfig({ accessToken });
  }
  return client;
}
function getPreferenceClient() {
  return new Preference(getClient());
}
function getPaymentClient() {
  return new Payment(getClient());
}

export { getPaymentClient as a, getPreferenceClient as g };
