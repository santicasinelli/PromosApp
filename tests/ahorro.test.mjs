import test from 'node:test';
import assert from 'node:assert/strict';
import { calcular, combinar, validar, inicial, campania, diaAR } from '../src/lib/ahorro.ts';
for (const [campo, n] of Object.entries({ precio: 4000, porcentaje: 20, ahorro: 1000 }))
  test('Precio desde ' + campo, () =>
    assert.deepEqual(calcular(5000, campo, n), { precio: 4000, porcentaje: 20, ahorro: 1000 }),
  );
const b = {
  porcentaje: 20,
  tipo: 'reintegro',
  compatible: true,
  medio: 'prueba',
  comercio: 'c',
  promo: 'p',
  tope: 2000,
  minimo: 8000,
  dias: [1],
  inicio: '2026-12-01',
  fin: '2026-12-31',
};
const best = (extra = {}, acepta = true) =>
  combinar(10000, 8000, 'p', 'c', acepta, [{ ...b, ...extra }], ['prueba'], '2026-12-14');
test('Caja, reintegro y costo efectivo', () => {
  const x = best();
  assert.equal(x.caja, 8000);
  assert.equal(x.adicional, 1600);
  assert.equal(x.efectivo, 6400);
  assert.equal(x.ahorro, 3600);
  assert.equal(best({ tope: 300, tipo: 'caja' }).caja, 7700);
});
test('Exige condiciones y compatibilidad explícitas', () => {
  for (const x of [
    { comercio: 'otro' },
    { promo: 'otra' },
    { sucursal: 'otra' },
    { medio: 'otro' },
    { compatible: false },
    { minimo: 8001 },
    { dias: [2] },
    { fin: '2026-12-13' },
  ])
    assert.equal(best(x), undefined);
  assert.equal(best({}, false), undefined);
});
test('Vigencia argentina a medianoche', () =>
  assert.equal(diaAR(new Date('2026-12-19T02:59Z')), '2026-12-18'));
test('Rechaza topes negativos, descuentos inválidos y publicaciones incompletas', () => {
  assert.ok(!campania.safeParse({ ...inicial, tope: -1 }).success);
  for (const o of [
    { valor: 101 },
    { pro: true },
    { tipo: 'cantidad', lleva: 1 },
    { modo: 'varios' },
    { inicio: '2026-01-02', fin: '2026-01-01' },
  ])
    assert.ok(validar({ ...inicial, ...o }));
});

import { retorno } from '../src/lib/retorno.ts';
test('Solo acepta rutas internas al regresar de caja', () => {
  const volver = (x) => retorno(new URL('https://example.org/login?redirect=' + encodeURIComponent(x)));
  assert.equal(volver('/caja'), '/caja');
  assert.equal(volver('//otro.example/'), '/');
  assert.equal(volver('/caja#secreto'), '/caja');
});

import { ordenar, score, ubicacion } from '../src/lib/descubrir.ts';
test('Descubrir prioriza intereses locales, diversifica y respeta foco y cercanía', () => {
  const make = (id, seller) => ({ id, title: id, seller: { id: seller, city: 'Tandil' } });
  const a = make('a', 1),
    b = { ...make('b', 1), preferida: true },
    c = make('c', 2);
  const now = Date.parse('2026-12-14T12:30:00-03:00');
  const keys = (m, f) =>
    ordenar([a, b, c], m, f, undefined, now)
      .map((p) => p.id)
      .join('');
  assert.equal(keys('vos'), 'bca');
  assert.equal(keys('vos', 'a'), 'acb');
  assert.equal(keys('cerca'), 'abc');
  for (const extra of [
    { preferida: true },
    { banco: 'Cuenta DNI' },
    { afinidad: 3 },
    { distance_m: 500 },
    { categoria: 'Comida' },
    { vence: '2026-12-15T03:00:00Z' },
  ]) {
    assert.ok(score({ ...a, ...extra }, now) > score(a, now));
  }
  assert.ok(score({ ...a, reciente: true }, now) < score(a, now));
  assert.equal(ubicacion({ seller: { online: true } }), '');
  assert.equal(campania.safeParse({ ...inicial, video: 'http://example.org/p.mp4' }).success, false);
});
