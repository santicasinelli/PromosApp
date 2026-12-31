import test from 'node:test';
import assert from 'node:assert/strict';
import { indexProduct } from '../src/lib/catalogSearch.ts';
import { reelFeed } from '../src/lib/reelFeed.ts';

const now = Date.parse('2026-12-31T02:00:00Z'); // miércoles en Argentina
function promo(id, title, shop, extra = {}) {
  return indexProduct({
    id, title, created_at: new Date(now).toISOString(),
    seller: { id: shop, business_name: shop }, ...extra,
  }, 'otros');
}
const source = [
  promo('1', 'Leche', 'A'),
  promo('2', 'Queso', 'B'),
  promo('3', 'Remera', 'C'),
  promo('4', 'Zapatillas', 'C'),
];
const feed = (options = {}, entries = source) => reelFeed(entries, {
  favorites: new Set(), following: new Set(), viewed: [], interested: [], skipped: [], keep: [],
  ...options,
}, now, () => 0);

test('Separa las preferencias de cada cuenta y las señales de la visita', () => {
  assert.equal(feed({ following: new Set(['C']) }).rows[0].seller.id, 'C');
  assert.equal(feed({ favorites: new Set(['2']) }).rows[0].id, '2');
  assert.equal(feed({ interested: ['3'], viewed: ['3'] }).rows[0].id, '4');
  assert.equal(feed({ skipped: ['1'] }).rows[0].seller.id, 'C');
  assert.equal(feed().rows[0].id, '1');
});

test('Revalida fechas, días y vencimientos incluso en enlaces compartidos', () => {
  const entries = [
    promo('1', 'Leche', 'A', { vence: new Date(now).toISOString() }),
    promo('2', 'Leche', 'A', { dias_validos: { modo: 'semana', dias: [4] } }),
    promo('3', 'Leche', 'A', { dias_validos: { modo: 'fechas', fechas: ['2026-12-30'] } }),
  ];
  const { rows } = feed({ shared: '1', keep: ['2'] }, entries);
  assert.deepEqual(rows.map(p => p.id), ['3']);
  assert.equal(rows[0].expiresAt, Date.parse('2026-12-31T03:00:00Z'));
  assert.equal(feed({ shared: '4' }).rows[0].id, '4');
});

test('Incluye alternativas, respeta la posición y evita duplicados entre tandas', () => {
  const entries = Array.from({ length: 40 }, (_, i) => promo(String(i), 'Leche', 'A'));
  entries.push(promo('otro', 'Café', 'B'));
  const first = feed({}, entries);
  assert.equal(first.rows.length, 24);
  assert.equal(first.rows[1].id, 'otro');
  assert.ok(first.hasMore);
  const viewed = first.rows.map(p => p.id);
  const second = feed({ viewed, keep: viewed.slice(-2) }, entries);
  assert.deepEqual(second.rows.slice(0, 2).map(p => p.id), viewed.slice(-2));
  assert.ok(second.rows.slice(2).every(p => !viewed.includes(p.id)));
  assert.equal(second.hasMore, false);
});

test('Pondera cercanía, descuento y novedades', () => {
  const base = promo('1', 'Leche', 'A');
  for (const extra of [{ distance_m: 50 }, { original_price: 500, promo_price: 200 }]) {
    assert.equal(feed({}, [base, promo('2', 'Queso', 'B', extra)]).rows[0].id, '2');
  }
  assert.equal(feed({}, [promo('2', 'Pan', 'B', { created_at: '2026-10-10' }), base]).rows[0].id, '1');
});
