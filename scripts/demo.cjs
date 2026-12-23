// Servidor local de ejemplo para recorrer la interfaz sin cuentas ni pagos.
const http = require('node:http');
const { join } = require('node:path');
const { readFileSync } = require('node:fs');
const { spawn } = require('node:child_process');
const app = join(__dirname, '..');
const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const city = { id: id(1), nombre: 'Tandil', provincia: 'Buenos Aires', pais: 'Argentina' };
const categories = ['Moda', 'Súper', 'Comida', 'Tecnología', 'Belleza'].map((nombre, i) => ({
  id: id(10 + i),
  nombre,
  imagen: null,
}));
const examples = [
  ['TechStore', 'earbuds', 'Auriculares Bluetooth', '-40%', 3, 29999, 49999, 1200, 4],
  ['Urban Shoes', 'sneaker', 'Zapatillas Running Air', '-30%', 0, 55999, 79999, 2400, 45],
  ['Burger House', 'burger', 'Combo Smash Burger', '2x1', 2, 12999, 25998, 800, 28],
  ['SoundLab', 'headphones', 'Auriculares Studio Pro', '-50%', 3, 74999, 149999, 3500, 68],
  ['Tienda Tandil', 'indumentaria', 'Remeras de algodón', '-30%', 0, 14000, 20000, 4100, 90],
  ['Mercado', 'Almacenysuper', 'Segunda unidad', '-20%', 1, 4000, 5000, 3700, 20],
  ['Belleza', 'Belleza', 'Cuidado personal', '-25%', 4, 9000, 12000, 4600, 36],
];
const filters = ['Destacadas', 'Exclusivas', 'En local'].map((nombre, i) => {
  const slug = nombre.toLowerCase().replace(' ', '');
  return { nombre, id: id(20 + i), slug, icono: slug + '.webp', orden: i };
});
const cards = examples.map(
  ([business_name, file, title, offer_label, cat, promo_price, original_price, distance_m, hours], i) => ({
    id: id(30 + i),
    title,
    offer_label,
    image_url: (i < 4 ? '/promos/' : '/categoria/') + file + '.webp',
    seller: { id: id(40 + i), business_name, city: 'Tandil' },
    promo_price,
    original_price,
    distance_m,
    vence: new Date(Date.now() + hours * 3600000).toISOString(),
    is_gold: i < 4,
    exclusiva: i >= 4,
    description: 'Oferta ficticia de la demo de Promos. Sin validez comercial.',
  }),
);
const normalize = (s) => (s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
function query(route, p, params) {
  if (normalize(p.p_ciudad || p.target_city || 'Tandil') !== 'tandil') return [];
  switch (route) {
    case 'comercio_contacto':
    case 'comercio_horario':
      return [];
    case 'comercio':
      return cards
        .filter((c) => 'eq.' + c.seller.id === params.get('id'))
        .map((c) => ({
          id: c.seller.id,
          nombre: c.seller.business_name,
          descripcion: 'Comercio de demostración en Tandil',
          online: false,
          fecha_creacion: '2026-01-01',
        }));
    case 'promo':
      return cards
        .filter((c) => 'eq.' + c.seller.id === params.get('id_comercio'))
        .map((c) => ({
          id: c.id,
          nombre: c.title,
          descripcion: c.description,
          oferta_personalizada: c.offer_label,
          precio: c.promo_price,
          precio_anterior: c.original_price,
          comercio: { id: c.seller.id, nombre: c.seller.business_name },
          promo_imagen: [{ path: c.image_url, orden: 1 }],
          promo_publicacion: [{ fin: c.vence, estado: 'ACTIVE' }],
        }));
    case 'categoria':
      return categories;
    case 'filtros':
      return filters;
    case 'rpc/listar_ciudades':
      return 'tandil'.includes(normalize(p.p_q)) ? [city] : [];
    case 'rpc/listar_promos_home':
      return [...cards]
        .sort((a, b) => a.distance_m - b.distance_m)
        .slice(0, 2)
        .map((c) => ({ ...c, section: 'nearby' }))
        .concat(
          cards.flatMap((c) =>
            ['all', ...(c.exclusiva ? ['exclusive'] : []), ...(c.is_gold ? ['featured'] : [])].map(
              (section) => ({ ...c, section }),
            ),
          ),
        );
    case 'rpc/promosapp_card_base':
      return cards;
    case 'rpc/buscar_promos':
      return cards.filter(
        (c, i) =>
          (!p.p_categoria_id || categories[examples[i][4]].id === p.p_categoria_id) &&
          normalize(c.title + ' ' + c.seller.business_name).includes(normalize(p.p_q)) &&
          (p.p_filtros || []).every(
            (f) => ({ hoy: true, enlocal: true, destacadas: c.is_gold, exclusivas: c.exclusiva })[f],
          ),
      );
    case 'rpc/map_promos':
      return cards.map((c, i) => ({
        id: c.id,
        title: c.title,
        seller_id: c.seller.id,
        business_name: c.seller.business_name,
        categoria: normalize(categories[examples[i][4]].nombre),
        promo_price: c.promo_price,
        lat: [-37.324, -37.317, -37.316, -37.323, -37.331, -37.333, -37.329, -37.32][i],
        lon: [-59.137, -59.139, -59.129, -59.126, -59.129, -59.139, -59.148, -59.149][i],
      }));
    default:
      return null;
  }
}
const images = new Map();
for (const { icono } of filters)
  images.set('/storage/v1/object/public/filtros/' + icono, join(app, 'public', 'filtros', icono));
const server = http.createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (images.has(path)) {
    res.writeHead(200, { 'Content-Type': 'image/webp', 'Access-Control-Allow-Origin': '*' });
    return res.end(readFileSync(images.get(path)));
  }
  res.setHeader('Content-Type', 'application/json');
  if (path === '/demo-local') return res.end(JSON.stringify({ demo: 'PromosApp' }));
  if (path.startsWith('/auth/')) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ message: 'La demo solo admite visitas sin sesión.' }));
  }
  try {
    let body = '';
    for await (const part of req) {
      body += part;
      if (body.length > 16000) throw Error();
    }
    const result = path.startsWith('/rest/v1/')
      ? query(path.slice(9), JSON.parse(body || '{}'), new URL(req.url, 'http://localhost').searchParams)
      : null;
    if (!result) res.statusCode = 404;
    res.end(JSON.stringify(result || { message: 'Función no disponible en la demo local.' }));
  } catch {
    res.writeHead(400).end('{}');
  }
});
server.on('error', async (err) => {
  if (err.code !== 'EADDRINUSE') throw err;
  const check = await fetch('http://127.0.0.1:54329/demo-local', { signal: AbortSignal.timeout(2000) });
  if ((await check.json()).demo !== 'PromosApp') throw err;
  console.log('Demo en ejecución en http://127.0.0.1:4321/');
  if (process.argv.includes('--abrir')) spawn('explorer.exe', ['http://127.0.0.1:4321/']);
});
server.listen(54329, '127.0.0.1', () => {
  console.log('Demo de Tandil con datos ficticios. Sin registro ni pagos. Ctrl+C para cerrar.');
  const astroBin = require(join(app, 'node_modules', 'astro', 'package.json')).bin;
  const args = [
    join('node_modules', 'astro', typeof astroBin === 'string' ? astroBin : astroBin.astro),
    'dev',
    '--host',
    '127.0.0.1',
  ];
  if (process.argv.includes('--abrir')) args.push('--open');
  const child = spawn(process.execPath, args, {
    cwd: app,
    stdio: 'inherit',
    env: {
      ...process.env,
      ASTRO_TELEMETRY_DISABLED: '1',
      PUBLIC_PROMOS_DEMO: '1',
      PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54329',
      PUBLIC_SUPABASE_ANON_KEY: 'solo-demo-local',
      MP_ACCESS_TOKEN: '',
      TEST_MP_ACCESS_TOKEN: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
    },
  });
  child.once('exit', (code) => {
    server.close();
    process.exitCode = code || 0;
  });
});
