import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const url = process.env.TEST_URL || 'http://127.0.0.1:4321';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'msedge' } : {});
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 860 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('promosapp_city', 'Tandil'));
    await page.goto(url);
    await page
      .waitForSelector('.promo-card', { timeout: 6500 })
      .catch(async () => console.log(errors, (await page.locator('body').innerText()).slice(0, 550)));
    await page.waitForTimeout(1700);
    await page.screenshot({ path: join(tmpdir(), 'promos-' + width + '.png') });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator('.promo-card').first().click({ timeout: 4000 });
    await page.getByRole('dialog').first().waitFor({ timeout: 4000 });
    await page.keyboard.press('Escape');
    await page.goto(url + '/buscar?q=algodón');
    await page.waitForSelector('.promo-card', { timeout: 6000 });
    await page.goto(url + '/pro');
    assert.equal(new URL(page.url()).pathname, '/');
    await page.goto(url + '/caja#' + 'a'.repeat(64));
    await page.getByText('Ingresar a caja').waitFor();
    await page.waitForFunction(() => !location.hash);
    assert.equal(await page.getByText('Calcular descuento').count(), 0);
    await page.goto(url + '/ahorro');
    assert.match(page.url(), /login/);
    console.log(width, errors);
    assert.deepEqual(errors, []);
  }
} finally {
  await browser.close();
}
