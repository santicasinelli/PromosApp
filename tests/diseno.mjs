import { chromium } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const baseURL = 'http://127.0.0.1:4321/';
assert.equal((await (await fetch('http://127.0.0.1:54329/demo-local')).json()).demo, 'PromosApp');
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'msedge' } : {});
try {
  for (const width of [390, 1280, 320, 768]) {
    const page = await browser.newPage({ baseURL, viewport: { width, height: 900 } });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('response', (r) => {
      if (r.url().startsWith(baseURL) && r.status() >= 400) errors.push(r.status() + ' ' + r.url());
    });
    const snap = async (label) => {
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(tmpdir(), 'promo-' + width + '-' + label + '.png') });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        width + ' ' + label,
      );
    };
    try {
      await page.goto('/');
      await page.getByText('Explorar Tandil sin GPS').waitFor();
      await snap('inicio');
      await page.getByText('Explorar Tandil sin GPS').click();
      await page.locator('.promo-card').first().waitFor();
      await snap('home');
      await page
        .getByRole('button', { name: /Agregar a favoritos: Auriculares Bluetooth/ })
        .first()
        .click();
      await page.locator('[aria-pressed=true]').first().waitFor();
      await page.getByRole('link', { name: 'Favoritos', exact: true }).first().click();
      await page.locator('.promo-card').first().waitFor();
      await snap('favoritos');
      await page.getByRole('link', { name: 'Cupones', exact: true }).first().click();
      await page.getByText('Ver condiciones →').first().waitFor();
      await snap('cupones');
      await page.getByText('Ver condiciones →').first().click();
      await page.getByRole('dialog').waitFor();
      await snap('detalle');
      await page.getByText('Ver perfil del comercio').click();
      await page.getByRole('heading', { name: 'TechStore' }).waitFor();
      await page.getByRole('button', { name: 'Guardar comercio' }).click();
      await page.getByRole('button', { name: 'Guardado', exact: true }).waitFor();
      await snap('comercio');
      await page.getByRole('link', { name: 'Favoritos', exact: true }).first().click();
      await page.getByRole('button', { name: 'Comercios', exact: true }).click();
      await page.getByRole('link', { name: 'TechStore', exact: true }).waitFor();
      await page.getByRole('link', { name: 'Inicio', exact: true }).click();
      await page.getByRole('button', { name: 'Filtros' }).click();
      await page.getByLabel('Descuento mínimo').selectOption('50');
      await page.getByRole('button', { name: 'Aplicar filtros' }).click();
      await page.getByText('2 resultados', { exact: false }).waitFor();
      await snap('buscar');
      await page.getByRole('link', { name: 'Mapa', exact: true }).click();
      await page.locator('.leaflet-marker-icon').first().waitFor();
      await snap('mapa');
      await page.getByRole('link', { name: 'Perfil', exact: true }).click();
      await page.getByRole('heading', { name: 'Mi perfil' }).waitFor();
      await snap('perfil');
      await page.getByRole('link', { name: 'Alertas', exact: true }).first().click();
      await page.getByRole('heading', { name: 'Alertas', exact: true }).waitFor();
      await snap('alertas');
      assert.deepEqual(errors, []);
      console.log('OK', width);
    } catch (e) {
      console.log(width, errors, page.url(), (await page.locator('body').innerText()).slice(0, 450));
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
