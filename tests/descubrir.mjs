import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
const baseURL = 'http://127.0.0.1:4321/';
assert.equal((await (await fetch('http://127.0.0.1:54329/demo-local')).json()).demo, 'PromosApp');
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'msedge' } : {});
const shared = (id) => '/descubrir?id=00000000-0000-4000-8000-0000000000' + id;
const errors = [];
try {
  for (const [width, height] of [
    [390, 844],
    [1280, 815],
    [320, 568],
    [768, 945],
  ]) {
    const mobile = width < 768;
    const page = await browser.newPage({
      baseURL,
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
      permissions: ['geolocation'],
      geolocation: { latitude: -37.322, longitude: -59.14 },
    });
    page.setDefaultTimeout(6000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => {
      if (r.url().startsWith(baseURL) && r.status() >= 400) errors.push(r.status() + ' ' + r.url());
    });
    await page.addInitScript(() => localStorage.setItem('promosapp_city', 'Tandil'));
    const story = page.locator('article.df-post[aria-hidden=false]');
    const title = () => story.locator('h2').innerText();
    const button = (name) => page.getByRole('button', { name, exact: true });
    const enter = async () => {
      await page.locator('nav.promos-nav a.nav-discover').click();
      await story.waitFor();
    };
    const step = async (old) => {
      await page.waitForFunction((old) => {
        const el = document.querySelector('.df-scroll'),
          a = document.querySelector('.df-post[aria-hidden=false] h2');
        return (
          a &&
          a.innerText !== old &&
          Math.abs(el.scrollTop / el.clientHeight - Math.round(el.scrollTop / el.clientHeight)) < 0.005
        );
      }, old);
      await page.waitForTimeout(110);
    };
    try {
      await page.goto('/');
      assert.deepEqual(await page.locator('.promos-nav>a').allInnerTexts(), [
        'Inicio',
        'Cupones',
        mobile ? 'Promos' : 'Descubrir',
        'Favoritos',
        'Perfil',
      ]);
      const start = Date.now();
      await enter();
      console.log(width, 'px · primera publicación en', Date.now() - start, 'ms');
      await page.goto(shared(32));
      await story.waitFor();
      await page.waitForTimeout(750);
      assert.equal(await title(), 'Combo Smash Burger');
      assert.ok(
        await page.evaluate(() => {
          const b = (e) => document.querySelector(e).getBoundingClientRect();
          return (
            (document.documentElement.scrollWidth <= innerWidth &&
              b('.df-post .df-cta').bottom < b('.promos-orb').top + 1) ||
            (innerWidth >= 768 && document.documentElement.scrollWidth <= innerWidth)
          );
        }),
      );
      await page.screenshot({ path: join(tmpdir(), 'df' + width + '.png') });
      await button('APLICAR CUPÓN').click();
      await page.getByText('Cupón de demostración').waitFor();
      await button('Cerrar').click();
      if (width === 320 || width === 768) continue;
      const first = await title();
      if (mobile) {
        const session = await page.context().newCDPSession(page);
        const touch = (type, y) =>
          session.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 160, y }] : [] });
        await touch('touchStart', 620);
        for (let y = 600; y >= 165; y -= 25) {
          await touch('touchMove', y);
          await page.waitForTimeout(23);
        }
        await touch('touchEnd');
      } else {
        await page.mouse.move(600, 310);
        await page.mouse.wheel(0, 120);
      }
      await step(first);
      const second = await title();
      assert.notEqual(second, first);
      await button('Ver condiciones').click();
      assert.equal(
        await page
          .locator('dialog')
          .getByText(/Generar QR|APLICAR CUPÓN/)
          .count(),
        0,
      );
      await page.keyboard.press('Escape');
      if (!mobile) {
        await page.keyboard.press('ArrowUp');
        await step(second);
        assert.equal(await title(), first);
        await page.keyboard.press('PageDown');
        await step(first);
        assert.equal(await title(), second);
      }
      if (mobile) {
        await page.touchscreen.tap(130, 300);
        await page.touchscreen.tap(130, 300);
      } else await story.dblclick({ position: { x: 130, y: 214 } });
      const liked = button('Me gusta'),
        saved = button('Guardar en favoritos');
      assert.equal(await liked.getAttribute('aria-pressed'), 'true');
      assert.equal(await saved.getAttribute('aria-pressed'), 'false');
      await saved.click();
      await button('Compartir').click();
      const url = await page.getByLabel('Enlace directo').inputValue();
      assert.equal(new URL(url).pathname, '/descubrir');
      assert.ok((await page.getByText('WhatsApp').getAttribute('href')).includes(encodeURIComponent(url)));
      await button('Cerrar').click();
      await page.locator('nav.promos-nav a[href="/favoritos"]').click();
      await page.locator('.promo-card').first().waitFor();
      await enter();
      assert.equal(await title(), second);
      assert.equal(await liked.getAttribute('aria-pressed'), 'true');
      assert.equal(await saved.getAttribute('aria-pressed'), 'true');
      await liked.click();
      assert.equal(await saved.getAttribute('aria-pressed'), 'true');
      await page.goto(shared(33));
      await button('Producto siguiente').click();
      assert.equal(await title(), 'Auriculares Bluetooth');
      await button('Producto anterior').click();
      await button('Cerca tuyo').click();
      await button('Usar mi ubicación').click();
      await story.waitFor();
      await button('Terminan hoy').click();
      await page.waitForFunction(
        () =>
          document.querySelector('.df-post[aria-hidden=false], .df-status strong') &&
          !document.body.innerText.includes('Buscando ofertas'),
      );
      await page.goto(url);
      assert.equal(await title(), second);
      if (!mobile) {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const t = Date.now();
        for (let i = 0; i < 63; i++) {
          const old = await title();
          await page.keyboard.press('ArrowDown');
          await step(old);
        }
        const n = await page.locator('.df-post').count();
        assert.ok(n <= 5);
        assert.ok((await page.locator('.df-scroll>*').count()) <= 52);
        console.log(
          '63 avances en',
          Date.now() - t,
          'ms con pausas de prueba ·',
          n,
          'publicaciones montadas',
        );
      }
    } catch (e) {
      await page.screenshot({ path: join(tmpdir(), 'dferror.png') });
      console.error(width, errors);
      throw e;
    } finally {
      await page.close();
    }
  }
  const retry = await browser.newPage({ baseURL, viewport: { width: 360, height: 740 }, permissions: [] });
  retry.setDefaultTimeout(6500);
  const sent = [];
  await retry.route('**/api/descubrir', async (r) => {
    const input = r.request().postDataJSON();
    sent.push(input);
    if (sent.length === 1) return r.fulfill({ status: 503, json: { error: 'Sin conexión' } });
    if (input.modo === 'hoy') return r.fulfill({ json: { items: [], cursor: null } });
    return r.continue();
  });
  await retry.goto(shared(30));
  await retry.getByRole('button', { name: 'Reintentar' }).click();
  await retry.locator('.df-post[aria-hidden=false]').waitFor();
  await retry.getByRole('button', { name: 'Cerca tuyo' }).click();
  await retry.getByRole('button', { name: 'Usar mi ubicación' }).click();
  await retry.getByText(/No pudimos acceder a tu ubicación/).waitFor();
  await retry.getByRole('button', { name: 'Terminan hoy' }).click();
  await retry.getByText('No hay ofertas que terminen hoy').waitFor();
  assert.ok(sent.every((x) => !x.coords && x.modo !== 'cerca'));
  await retry.getByRole('button', { name: 'Ver Para vos' }).click();
  await retry.locator('.df-post[aria-hidden=false]').waitFor();
  await retry.close();
  console.log('OK reintento, ubicación denegada y catálogo vacío');
  const video = '../Promos-Muse/Correccion/Promos-Muse-20s-corregido.mp4';
  if (existsSync(video)) {
    const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(8000);
    await page.route('**/test.mp4', (route) => route.fulfill({ path: video, contentType: 'video/mp4' }));
    await page.route('**/api/descubrir', async (route) => {
      const res = await route.fetch(),
        json = await res.json();
      if (json.items?.[0])
        json.items[0].seller.campania = { ...json.items[0].seller.campania, video: '/test.mp4' };
      await route.fulfill({ json });
    });
    await page.goto(shared(32));
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0);
    assert.ok(await page.locator('video').evaluate((v) => v.muted));
    await page.getByRole('button', { name: 'Pausar' }).click();
    await page.waitForFunction(() => document.querySelector('video')?.paused);
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => !document.querySelector('video'));
    await page.close();
    console.log('OK video local de campaña, inicio silenciado, pausa y liberación');
  }
  assert.deepEqual(errors, []);
  console.log(
    'OK navegación, gestos, estados, guardar, Me gusta, GPS, enlaces, carrusel y carga incremental',
  );
} finally {
  await browser.close();
}
