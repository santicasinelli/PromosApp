// node --test scripts/catalog.test.mjs (Node 22.18+)
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, catalogTypes, classifyProduct, groupForName } from '../src/lib/productCatalog.ts';
import { indexProduct, relatedPromos, searchCatalog } from '../src/lib/catalogSearch.ts';

const now = Date.parse('2026-12-31T02:00:00Z'); // miércoles 30 en Argentina
function product(id, title, shop, price, extra = {}) {
  return indexProduct({
    id, title, seller: { id: shop, business_name: shop }, promo_price: price,
    filtros: [], created_at: new Date(now).toISOString(), ...extra,
  }, 'alimentos');
}
const entries = [
  product('1', '25% OFF en Detergente Limón', 'Uno', 1500),
  product('2', 'Detergente limon', 'Dos', 1100),
  product('3', '2x1 en detergentes', 'Tres', null),
  product('4', 'Ramos de flores', 'Tres', 3000),
  product('5', 'Café molido La planta de café', 'Tres', 4000),
  product('6', 'Shampoo', 'Dos', 900),
  product('7', 'Leche', 'Dos', 1300, { description: 'Entera · 1lts.' }),
  product('8', 'Leche', 'Dos', 2000, { description: 'Entera · 2lts.' }),
  product('9', 'Limpieza facial', 'Uno', 2000),
];
const search = (options, source = entries) => searchCatalog(source, {
  q: '', filters: [], radius: 5000, limit: 40, offset: 0, ...options,
}, now);

test('El detalle encuentra el comercio y la subcategoría más allá de la primera página', () => {
  const source = [
    product('a', 'Detergente', 'Uno', 200),
    ...Array.from({ length: 120 }, (_, i) => product(String(i), 'Leche', 'Dos', 100)),
    product('b', 'Papel higiénico', 'Uno', 100),
    product('c', 'Lavandina', 'Dos', 300),
    product('d', 'Lavandina', 'Uno', 100, { vence: '2026-01-01' }),
  ];
  const result = relatedPromos(source, 'a', now);
  assert.deepEqual(result.moreFromSeller.map(p => p.id), ['b']);
  assert.deepEqual(result.recommended.map(p => p.id), ['c']);
  assert.deepEqual(relatedPromos(source, 'b', now).recommended, []);
  assert.equal(relatedPromos(source, 'inexistente', now), null);
});

test('Si un solo comercio ofrece el tipo de producto, reparte las alternativas entre las dos filas', () => {
  const source = Array.from({ length: 20 }, (_, i) => product(String(i), 'Leche', 'Uno', 100));
  const { moreFromSeller, recommended } = relatedPromos(source, '0', now);
  const ids = new Set([...moreFromSeller, ...recommended].map(p => p.id));
  assert.equal(ids.size, 16);
  assert.ok(!ids.has('0'));
});

test('Los enlaces y las imágenes identifican categorías únicas', () => {
  assert.equal(new Set(catalog.map(g => g.photo)).size, catalog.length);
  assert.equal(new Set(catalogTypes.map(t => t.slug)).size, catalogTypes.length);
  assert.equal(groupForName('Hogar & Deco'), 'hogar');
  assert.equal(groupForName('Belleza'), 'belleza');
  assert.equal(groupForName('Belleza e higiene'), 'belleza');
  assert.equal(groupForName('Salud y belleza'), 'belleza');
  assert.equal(groupForName('Almacén & Super'), 'alimentos');
});

test('El tipo de producto prevalece sobre el rubro del vendedor', () => {
  for (const [title, group, item] of [
    ['Jabón para ropa', 'hogar', 'lavado'], ['Detergente', 'hogar', 'limpieza'],
    ['Almohadones', 'hogar', 'decoracion'], ['Macetas', 'hogar', 'plantas'],
    ['Jabón de manos', 'belleza', 'higiene'], ['Pasta dental', 'belleza', 'dental'],
    ['Crema de leche', 'alimentos', 'lacteos'], ['Agua micelar', 'belleza', 'piel'],
    ['Galletitas de agua', 'alimentos', 'panaderia'], ['Vino tinto', 'bebidas', 'vinos'],
    ['Menú de sushi', 'comidas', 'sushi'], ['Arroz para sushi', 'alimentos', 'almacen'],
    ['Happy hour en tragos', 'comidas', 'tragos'], ['Gin tonic', 'comidas', 'tragos'],
    ['Gin London Dry', 'bebidas', 'aperitivos'],
    ['Nafta súper para autos', 'movilidad', 'combustible'],
    ['Filtro de combustible para autos', 'movilidad', 'autos'],
    ['Bebés: pañales talle M', 'belleza', 'panales'], ['Mamaderas', 'otros', 'bebes'],
    ['Taladro inalámbrico', 'hogar', 'herramientas'],
  ]) assert.deepEqual(classifyProduct(title, 'otros'), { group, item }, title);
  assert.deepEqual(classifyProduct('Oferta del día', 'hogar'), { group: 'hogar', item: null });
});

test('El buscador distingue tamaños, reconoce equivalencias y evita coincidencias de marca', () => {
  assert.equal(search({ q: 'champú' }).total, 1);
  assert.equal(search({ q: 'leche 1 L' }).total, 1);
  assert.equal(search({ q: 'limpieza' }).total, 3);
  assert.equal(search({ q: 'plantas' }).rows[0].id, '4');
  assert.equal(search({ q: 'plantas' }).total, 1);
  assert.equal(search({ q: 'inexistente' }).total, 0);
});

test('Compara todos los comercios antes de paginar y deja los precios desconocidos al final', () => {
  const options = { q: 'detergentes', group: 'hogar', item: 'limpieza', order: 'precio' };
  const result = search({ ...options, limit: 1 });
  assert.equal(result.total, 3);
  assert.equal(result.shops.length, 3);
  assert.equal(result.rows[0].id, '2');
  assert.deepEqual(search({ ...options, offset: 1 }).rows.map(p => p.id), ['1', '3']);
  assert.equal(search({ ...options, shop: 'Uno' }).total, 1);
  assert.equal(search({ q: 'limon detergente' }).total, 2);
  assert.equal(search({ group: 'hogar', item: 'limpieza' }).counts.plantas, 1);
});

test('La categoría y subcategoría guardadas en la promo mandan sobre el título', () => {
  const source = [
    product('x', '2x1 en bebidas', 'Uno', 1000, {
      categoria_slug: 'comidas',
      subcategoria_slug: 'tragos',
    }),
  ];
  assert.equal(search({ group: 'comidas', item: 'tragos' }, source).total, 1);
  assert.equal(search({ group: 'bebidas' }, source).total, 0);
});

test('El ranking de comercios usa seguidores y promos vigentes antes de paginar', () => {
  const source = Array.from({ length: 12 }, (_, i) => product(String(i), 'Leche', 'Local ' + i, 100));
  source.push(product('extra', 'Leche', 'Local 7', 90));
  source.push(product('old', 'Leche', 'Vencido', 90, { vence: '2026-01-01T00:00:00Z' }));
  source.push(product('other', 'Detergente', 'Otro', 90));
  const followers = new Map([['Vencido', 100], ['Otro', 90], ['Local 9', 3]]);
  const options = { followers, group: 'alimentos', limit: 1 };
  const result = search(options, source);
  assert.equal(result.shopCount, 12);
  assert.equal(result.shops.length, 10);
  assert.deepEqual(result.shops.slice(0, 2).map(s => s.name), ['Local 9', 'Local 7']);
  assert.deepEqual(search({ ...options, shop: 'Local 7' }, source).shops, result.shops);
});

test('Ordena por vencimiento y por cercanía, dejando los datos faltantes al final', () => {
  const source = [
    product('a', 'Detergente', 'Uno', 1500, { vence: '2027-01-10T03:00:00Z', distance_m: 3000 }),
    product('b', 'Detergente', 'Dos', 1100, { vence: '2027-01-02T03:00:00Z', distance_m: 500 }),
    product('c', 'Detergente', 'Tres', null, { vence: null, distance_m: null }),
  ];
  assert.deepEqual(search({ order: 'vencimiento' }, source).rows.map(r => r.id), ['b', 'a', 'c']);
  assert.deepEqual(search({ order: 'cercanos' }, source).rows.map(r => r.id), ['b', 'a', 'c']);
});

test('Hoy respeta la fecha argentina y se combina con distancia y otras condiciones', () => {
  const source = [3, 4].map(d => product(String(d), 'Queso', 'Uno', 800, {
    filtros: ['online'], distance_m: 700, dias_validos: { modo: 'semana', dias: [d] },
  }));
  const filters = ['hoy', 'cercatuyo', 'online'];
  assert.equal(search({ filters }, source).rows[0].id, '3');
  assert.equal(search({ filters, radius: 500 }, source).total, 0);
  assert.equal(search({ filters: [...filters, 'exclusivas'] }, source).total, 0);
});

test('Hoy filtra por día de semana o fecha puntual y excluye lo que no aplica hoy', () => {
  const source = [
    product('semana-si', 'Queso', 'Uno', 800, { dias_validos: { modo: 'semana', dias: [3] } }),
    product('semana-no', 'Queso', 'Dos', 800, { dias_validos: { modo: 'semana', dias: [4] } }),
    product('fecha-si', 'Queso', 'Tres', 800, { dias_validos: { modo: 'fechas', fechas: ['2026-12-30'] } }),
    product('fecha-no', 'Queso', 'Cuatro', 800, { dias_validos: { modo: 'fechas', fechas: ['2026-12-29'] } }),
    product('todos', 'Queso', 'Cinco', 800),
  ];
  const ids = search({ filters: ['hoy'] }, source).rows.map(r => r.id).sort();
  assert.deepEqual(ids, ['fecha-si', 'semana-si', 'todos']);
});
