import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import decode from 'jsqr';
import sharp from 'sharp';

/** Astro, emisión, cotización y confirmación reales sobre la base desechable.
 * Las consultas GET de sucursales y detalle usan datos de presentación. */
export async function probarCaja(url, promo, cliente, caja, pg) {
  const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'msedge' } : {});
  try {
    const origin = new URL(url).origin;
    const open = async (token, width) => {
      const page = await browser.newPage({ viewport: { width, height: 840 } });
      page.setDefaultTimeout(8000);
      await page.context().addCookies([
        {
          name: 'sb-127-auth-token',
          value:
            'base64-' +
            Buffer.from(
              JSON.stringify({
                access_token: token,
                refresh_token: 'local',
                expires_at: Math.floor(Date.now() / 1000) + 3600,
                token_type: 'bearer',
                user: { id: token },
              }),
            ).toString('base64url'),
          url: origin,
        },
      ]);
      await page.route('**/api/favorites', (r) =>
        r.fulfill({ json: { authenticated: true, favorites: [] } }),
      );
      await page.route('**/api/plataforma/sucursales?caja=1', (r) =>
        r.fulfill({ json: { filas: [], central: true } }),
      );
      await page.route('**/api/plataforma/evento', (r) => r.fulfill({ json: { ok: true } }));
      await page.route('**/api/plataforma/detalle', (r) =>
        r.fulfill({
          json: {
            card: {
              title: 'Café 2×1',
              seller: {
                id: promo,
                business_name: 'Prueba',
                campania: {
                  canjeable: true,
                  tipo: 'cantidad',
                  lleva: 2,
                  paga: 1,
                  sucursales: [],
                  productos: [],
                  condiciones: 'Mismo precio',
                },
              },
            },
            bancos: [],
            medios: [],
            sucursales: [],
          },
        }),
      );
      return page;
    };
    const consumer = await open(cliente, 320);
    const merchant = await open(caja, 390);
    const count = async () => Number((await pg.query('select count(*) n from ah_comision')).rows[0].n);
    const before = await count();
    const viewed = consumer.waitForResponse(
      (r) => r.url().endsWith('/api/descubrir') && r.request().postDataJSON().tipo === 'vista' && r.ok(),
    );
    await consumer.goto(origin + '/descubrir?id=' + promo);
    const like = consumer.getByRole('button', { name: 'Me gusta' });
    const liked = consumer.waitForResponse(
      (r) => r.url().endsWith('/api/descubrir') && r.request().postDataJSON().tipo === 'gusta' && r.ok(),
    );
    await like.click();
    await Promise.all([viewed, liked]);
    await consumer.reload();
    assert.equal(await like.getAttribute('aria-pressed'), 'true');
    const unliked = consumer.waitForResponse(
      (r) => r.url().endsWith('/api/descubrir') && r.request().postDataJSON().tipo === 'quitar' && r.ok(),
    );
    await like.click();
    await unliked;
    await consumer.getByRole('button', { name: 'APLICAR CUPÓN' }).click();
    await consumer.getByText('Mismo precio', { exact: false }).first().waitFor();
    await consumer.getByRole('button', { name: 'Generar QR de 2 minutos' }).click();
    const qr = consumer.locator('svg[width="210"]');
    const { data, info } = await sharp(await qr.screenshot())
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const link = decode(new Uint8ClampedArray(data), info.width, info.height)?.data;
    assert.ok(link && link.startsWith(origin + '/caja#'));
    assert.equal(await count(), before);
    await merchant.goto(link);
    await merchant.waitForFunction(
      () => location.hash === '' && document.querySelector('input')?.value.length === 64,
    );
    assert.equal(await count(), before);
    await merchant.getByLabel('Importe elegible').fill('4000');
    await merchant.getByLabel('Unidades de igual valor').fill('2');
    await merchant.getByText('Calcular descuento').click();
    await merchant.getByText('Confirmo que apliqué el descuento').waitFor();
    assert.equal(await count(), before);
    for (const page of [consumer, merchant])
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await merchant.getByText('Confirmo que apliqué el descuento').click();
    await merchant.getByText('Canje confirmado').waitFor();
    assert.equal(await count(), before + 1);
    assert.equal(
      (
        await pg.query(
          'select count(*) n from ah_evento e join ah_movimiento m on m.comprobante=e.emision join ah_comision c on c.id=m.id where e.descubrir and e.promo=$1',
          [promo],
        )
      ).rows[0].n,
      '1',
    );
    console.log('OK Descubrir → QR leído desde pantalla de 320 px y confirmado en caja de 390 px');
    // Revisión visual de los paneles con respuestas de ejemplo.
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const mock = (page, action, json) =>
      page.route('**/api/plataforma/' + action, (r) => r.fulfill({ json }));
    const panel = async (page, name) => {
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(tmpdir(), 'tandil-' + name + '.png') });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
    };
    const finanzas = {
      config: { comision: 300 },
      saldos: [{ pendiente: 300, cobrado: 600 }],
      data: [
        {
          id: promo,
          monto: 300,
          fecha: '2026-12-22T16:30:00Z',
          canje: { local: 'Café de prueba', total: 2000 },
        },
      ],
      count: 1,
      empleados: [],
    };
    const metricas = {
      Interesados: 9,
      Guardados: 6,
      Vistas: 32,
      Canjes: 3,
      Compras: 12000,
      Descuentos: 6000,
      'Consumo neto': 6000,
    };
    await mock(merchant, 'sucursales', [{ id: promo, direccion: 'Sucursal Centro' }]);
    await mock(merchant, 'finanzas', finanzas);
    await mock(merchant, 'metricas', {
      dias: { '2026-12-22': 32 },
      total: metricas,
      descubrir: (await pg.query('select ah_metricas(id_comercio) as datos from promo where id=$1', [promo]))
        .rows[0].datos.descubrir,
      promos: [{ id: promo, nombre: 'Café 2×1', metricas }],
      canjes: [],
    });
    await merchant.goto(origin + '/metricas');
    await merchant.getByText('Cupones generados', { exact: false }).first().waitFor();
    await merchant.getByText('Empleados y permisos de caja').click();
    await merchant.getByText('Autorizar en esta sucursal').waitFor();
    await panel(merchant, 'comercio');
    await mock(consumer, 'finanzas', finanzas);
    await mock(consumer, 'gestion', { tablas: ['promo', 'ah_reporte'], data: [], count: 0, full: true });
    await mock(consumer, 'catalogo', {
      comercios: [{ id: promo, nombre: 'Café de prueba' }],
      categorias: [{ id: promo, nombre: 'Gastronomía' }],
      sucursales: [],
    });
    await consumer.goto(origin + '/gestion');
    await consumer.getByText('Cargar oferta pública de Tandil').click();
    await consumer.getByText('Publicar gratis').waitFor();
    await consumer.getByText('Tarifa para próximos canjes').click();
    await panel(consumer, 'gestion');
    console.log('OK paneles comerciales y administrativos en móvil con datos simulados');
  } finally {
    await browser.close();
  }
}
