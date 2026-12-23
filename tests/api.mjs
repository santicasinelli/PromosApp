// Servidor de contrato local. Reemplaza Auth y el transporte REST, no el cálculo PostgreSQL.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { setTimeout as pause } from 'node:timers/promises';
export async function testAPI(pg, usuario, comerciante, otro, promo) {
  const tokens = new Map([
    [randomUUID(), usuario],
    [randomUUID(), comerciante],
    [randomUUID(), otro],
  ]);
  const [cliente, caja, ajeno] = tokens.keys();
  const key = randomUUID();
  const httpServer = http.createServer(async (req, res) => {
    const reply = (x, code = 200) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(x));
    };
    const token = req.headers.authorization?.slice(7);
    if (req.url === '/auth/v1/user')
      return tokens.has(token)
        ? reply({ id: tokens.get(token), aud: 'authenticated', role: 'authenticated' })
        : reply({ message: 'Inválido' }, 401);
    if (token !== key) return reply({ message: 'Sin permiso' }, 403);
    try {
      let raw = '';
      for await (const buf of req) raw += buf;
      const args = JSON.parse(raw || '{}');
      if (req.url === '/rest/v1/rpc/ah_descubrir') {
        const fields = [
          'actor',
          'ciudad_elegida',
          'modo',
          'latitud',
          'longitud',
          'foco',
          'despues',
          'cantidad',
        ];
        return reply(
          (
            await pg.query(
              'select ah_descubrir($1,$2,$3,$4,$5,$6,$7,$8) v',
              fields.map((k) => args[k]),
            )
          ).rows[0].v,
        );
      }
      if (req.url === '/rest/v1/rpc/ah_limitar')
        return reply((await pg.query('select ah_limitar($1) as v', [args.actor_id])).rows[0].v);
      if (req.url === '/rest/v1/rpc/ah_emitir_descubrir') {
        return reply(
          (
            await pg.query('select ah_emitir_descubrir($1,$2,$3,$4) v', [
              args.actor,
              args.oferta,
              args.secreto,
              args.corto,
            ])
          ).rows[0].v,
        );
      }
      if (req.url === '/rest/v1/rpc/ah_senal') {
        return reply(
          (
            await pg.query('select ah_senal($1,$2,$3,$4,$5) v', [
              args.actor,
              args.oferta,
              args.accion,
              args.clave,
              args.tiempo,
            ])
          ).rows[0].v,
        );
      }
      if (req.url === '/rest/v1/rpc/ah_canje') {
        const fields = [
          'actor',
          'operacion',
          'oferta',
          'secreto',
          'corto',
          'importe',
          'esperado',
          'suc',
          'unidades',
          'tarifa_esperada',
        ];
        return reply(
          (
            await pg.query(
              'select ah_canje($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as v',
              fields.map((f) => args[f]),
            )
          ).rows[0].v,
        );
      }
      reply({ message: 'Ruta fuera del contrato' }, 404);
    } catch (e) {
      reply({ code: e.code, message: e.message }, 400);
    }
  });
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const host = 'http://127.0.0.1:' + httpServer.address().port;
  const port = 45183;
  const child = spawn(
    process.execPath,
    [
      'node_modules/astro/bin/astro.mjs',
      'dev',
      '--ignore-lock',
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
    ],
    {
      windowsHide: true,
      env: {
        ...process.env,
        NODE_ENV: 'development',
        PUBLIC_SITE_URL: 'http://127.0.0.1:' + port,
        PUBLIC_SUPABASE_URL: host,
        PUBLIC_SUPABASE_ANON_KEY: randomUUID(),
        SUPABASE_SERVICE_ROLE_KEY: key,
        MP_ACCESS_TOKEN: '',
        TEST_MP_ACCESS_TOKEN: '',
        PROMOS_HABILITAR_COBROS: 'no',
        ASTRO_TELEMETRY_DISABLED: '1',
      },
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  );
  let log = '';
  child.stderr.on('data', (x) => {
    log += x;
  });
  try {
    const url = 'http://127.0.0.1:' + port + '/api/plataforma/';
    for (let i = 0; i < 70; i++) {
      if (child.exitCode !== null) throw Error('No se pudo iniciar Astro');
      if (await fetch(url + 'emitir', { method: 'POST' }).catch(() => false)) break;
      await pause(250);
    }
    const send = async (action, token, b, status = 200) => {
      const r = await fetch(url + action, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(b),
      });
      const text = await r.text();
      assert.equal(r.status, status, action + ' ' + text.slice(0, 200));
      return JSON.parse(text);
    };
    await send('../descubrir', 'invalido', { tipo: 'gusta', promo }, 401);
    await send('../descubrir', cliente, { modo: 'cerca', ciudad: 'Tandil' }, 400);
    await send('../descubrir', cliente, { tipo: 'cupon', promo }, 400);
    await send('emitir', 'invalido', { promo }, 401);
    for (const path of ['webhook', 'create-preference'])
      assert.equal((await fetch(new URL('/api/checkout/' + path, url), { method: 'POST' })).status, 410);
    assert.equal(
      (
        await fetch(url + 'confirmar', {
          method: 'POST',
          headers: { origin: 'https://example.org', 'content-type': 'application/json' },
          body: '{}',
        })
      ).status,
      403,
    );
    const emit = await send('emitir', cliente, { promo });
    assert.equal(new URL(emit.url).hash, '#' + emit.token);
    assert.equal(new URL(emit.url).pathname, '/caja');
    await send('contratar', cliente, {}, 410);
    await send('pago', cliente, {}, 410);
    assert.match(emit.pin, /^\d{8}$/);
    assert.equal(emit.token.length, 64);
    const v = { codigo: emit.pin, compra: 6000, unidades: 2 };
    await send('cotizar', ajeno, v, 409);
    const quote = await send('cotizar', caja, v);
    assert.equal(quote.ahorro, 3000);
    assert.equal(quote.comision, 300);
    const confirm = { ...v, comision: quote.comision, ahorro: quote.ahorro, cotizacion: quote.cotizacion };
    await send('confirmar', caja, { ...confirm, compra: 8000 }, 409);
    await send('confirmar', caja, { ...confirm, ahorro: 1 }, 409);
    await send('confirmar', caja, { ...confirm, comision: 0 }, 409);
    assert.ok((await send('confirmar', caja, confirm)).recibo);
    await send('confirmar', caja, confirm, 409);
    await send('cotizar', caja, { ...v, codigo: emit.token }, 409);
    if (process.env.TEST_CAJA === '1')
      await (await import('./caja.mjs')).probarCaja(url, promo, cliente, caja, pg);
    console.log(
      'OK API Astro → PostgreSQL: identidad, PIN, cotización firmada, canje y bloqueo del QR asociado',
    );
  } catch (e) {
    console.error(log.slice(-1200));
    throw e;
  } finally {
    child.kill();
    httpServer.closeAllConnections();
    httpServer.close();
  }
}
