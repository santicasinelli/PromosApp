/**
 * Carga comercios y promos de prueba en Tandil para ver la Home, el mapa y los
 * perfiles con datos.
 *
 *   node scripts/seed-promos-prueba.mjs
 *   node scripts/seed-promos-prueba.mjs --clean
 *
 * Los comercios de prueba llevan el prefijo "PRUEBA · " en el nombre y
 * pertenecen a un vendedor de prueba dedicado (comercios.prueba@promosapp.test).
 * Las promos llevan el prefijo "PRUEBA · " en el título. `--clean` elimina
 * todo lo creado por este script sin tocar comercios ni promos reales.
 * Las imágenes son fotos de internet (Unsplash) enlazadas directamente.
 *
 * Usa `SUPABASE_SERVICE_ROLE_KEY` de `.env`, igual que `seed-ciudades.mjs`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PREFIX = 'PRUEBA · ';
const TEST_DESC = 'Promo de prueba para ver la app. No es una oferta real.';
const TEST_SELLER_EMAIL = 'comercios.prueba@promosapp.test';
const DIAS = 7;

function loadEnv(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

const env = { ...loadEnv(path.join(ROOT, '.env')), ...loadEnv(path.join(ROOT, '.env.local')) };
const URL_ = env.PUBLIC_SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !KEY) {
  console.error('Falta PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env / .env.local');
  process.exit(1);
}

const sb = createClient(URL_, KEY, { auth: { persistSession: false } });

function todayAr() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function addDays(date, days) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const days = Array.from({ length: DIAS }, (_, i) => addDays(todayAr(), i));
const inicio = `${days[0]}T00:00:00-03:00`;
const fin = `${addDays(days[days.length - 1], 1)}T00:00:00-03:00`;

// Imágenes de prueba tomadas de internet (Unsplash, licencia libre), con
// recorte 3:4 para que entren igual que las fotos reales de las promos.
const IMG = {
  gaseosas: '1594971475674-6a97f8fe8c2b',
  limpieza: '1759846866217-e627e4478f82',
  snacks: '1641693148759-843d17ceac24',
  cafe: '1564327367919-cb377ea6a88f',
  helado: '1629385701021-fcd568a743e8',
  auriculares: '1505740420928-5e560c06d30e',
  pizza: '1600628421066-f6bda6a7b976',
  hamburguesa: '1601718142671-861e5421ca48',
  ropa: '1441984904996-e0b6ba687e04',
  accesorios: '1509695507497-903c140c43b0',
  maquillaje: '1522335789203-aabd1fc54bc9',
  remeras: '1612423284934-2850a4ea6b0f',
  zapatillas: '1633464129147-777bdcc97c1d',
  living: '1554995207-c18c203602cb',
  cine: '1561722798-9a732d141027',
  bicis: '1610651218119-cd161e98b319',
};
const unsplash = (id) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&crop=entropy&w=900&h=1200&q=80&fm=jpg`;

// Comercios de prueba nuevos (se crean con el vendedor de prueba). Coordenadas
// repartidas por Tandil para que se vean pines distintos en el mapa.
const testComercios = [
  {
    slug: 'cafe-plaza',
    nombre: 'PRUEBA · Café de la Plaza',
    descripcion: 'Cafetería de especialidad y heladería artesanal en pleno centro.',
    calle: 'San Martín',
    nro: '650',
    lat: -37.3225,
    lon: -59.134,
  },
  {
    slug: 'moda-tandil',
    nombre: 'PRUEBA · Moda Tandil',
    descripcion: 'Tienda de ropa urbana y accesorios con nuevas colecciones cada semana.',
    calle: 'Belgrano',
    nro: '780',
    lat: -37.3253,
    lon: -59.1362,
  },
  {
    slug: 'tecno-express',
    nombre: 'PRUEBA · Tecnología Express',
    descripcion: 'Celulares, auriculares y accesorios tecnológicos. Envíos y retiro en local.',
    calle: 'Chacabuco',
    nro: '420',
    lat: -37.3184,
    lon: -59.1285,
  },
  {
    slug: 'bella-estetica',
    nombre: 'PRUEBA · Bella Estética',
    descripcion: 'Centro de estética y belleza: maquillaje, tratamientos faciales y perfumería.',
    calle: '9 de Julio',
    nro: '980',
    lat: -37.3168,
    lon: -59.1402,
  },
  {
    slug: 'parrilla-fogon',
    nombre: 'PRUEBA · Parrilla El Fogón',
    descripcion: 'Parrilla, pizzas a la piedra y hamburguesas caseras. Ideal para compartir.',
    calle: 'Av. España',
    nro: '1250',
    lat: -37.3292,
    lon: -59.1268,
  },
  {
    slug: 'mercado-verde',
    nombre: 'PRUEBA · Mercado Verde',
    descripcion: 'Almacén natural, productos de limpieza y bebidas para el día a día.',
    calle: 'Pinto',
    nro: '850',
    lat: -37.3262,
    lon: -59.1208,
  },
  {
    slug: 'muebles-hogar',
    nombre: 'PRUEBA · Muebles & Hogar',
    descripcion: 'Muebles, deco y soluciones para renovar tu casa.',
    calle: 'Av. del Valle',
    nro: '450',
    lat: -37.3148,
    lon: -59.1182,
  },
  {
    slug: 'diversion-tandil',
    nombre: 'PRUEBA · Diversión Tandil',
    descripcion: 'Cine, bowling y escape rooms para toda la familia.',
    calle: 'Av. Colón',
    nro: '1500',
    lat: -37.3082,
    lon: -59.1425,
  },
  {
    slug: 'ruedas-tandil',
    nombre: 'PRUEBA · Ruedas Tandil',
    descripcion: 'Bicicletería y taller: service, accesorios y movilidad urbana.',
    calle: 'Av. Rivadavia',
    nro: '2100',
    lat: -37.336,
    lon: -59.121,
  },
];

const seed = [
  // ===== Promos de prueba sobre comercios reales existentes =====
  // DIA — Almacén & Super
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Almacén & Super',
    oferta: '2x1',
    titulo: '2x1 en gaseosas',
    precio: 2500,
    anterior: 5000,
    canal: 'enlocal',
    imagen: unsplash(IMG.gaseosas),
  },
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Almacén & Super',
    oferta: '30% OFF',
    titulo: '30% OFF en limpieza',
    precio: 3500,
    anterior: 5000,
    canal: 'ambas',
    imagen: unsplash(IMG.limpieza),
  },
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Almacén & Super',
    oferta: '50% OFF',
    titulo: '50% OFF en snacks',
    precio: 1500,
    anterior: 3000,
    canal: 'enlocal',
    exclusiva: true,
    imagen: unsplash(IMG.snacks),
  },
  // DIA — Café & Helado
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Café & Helado',
    oferta: '2x1',
    titulo: '2x1 en café',
    precio: 1800,
    anterior: 3600,
    canal: 'enlocal',
    imagen: unsplash(IMG.cafe),
  },
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Café & Helado',
    oferta: '2x1',
    titulo: '2x1 en helados',
    precio: 2400,
    anterior: 4800,
    canal: 'enlocal',
    imagen: unsplash(IMG.helado),
  },
  // DIA — Electro
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Electro',
    oferta: '20% OFF',
    titulo: '20% OFF en electro',
    precio: 40000,
    anterior: 50000,
    canal: 'ambas',
    imagen: unsplash(IMG.auriculares),
  },
  // DIA — Resto & Bar
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Resto & Bar',
    oferta: '2x1',
    titulo: '2x1 en pizzas',
    precio: 9000,
    anterior: 18000,
    canal: 'enlocal',
    destacar: true,
    instagram: true,
    imagen: unsplash(IMG.pizza),
  },
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Resto & Bar',
    oferta: '30% OFF',
    titulo: '30% OFF en hamburguesas',
    precio: 7000,
    anterior: 10000,
    canal: 'enlocal',
    imagen: unsplash(IMG.hamburguesa),
  },
  // Fulanas — Indumentaria
  {
    comercio: 'e6df264f-6db6-42ed-b49c-aa580d3b08a2',
    categoria: 'Indumentaria',
    oferta: '50% OFF',
    titulo: '50% OFF en prendas seleccionadas',
    precio: 7500,
    anterior: 15000,
    canal: 'enlocal',
    destacar: true,
    instagram: true,
    imagen: unsplash(IMG.ropa),
  },
  {
    comercio: 'e6df264f-6db6-42ed-b49c-aa580d3b08a2',
    categoria: 'Indumentaria',
    oferta: '2x1',
    titulo: '2x1 en accesorios',
    precio: 4000,
    anterior: 8000,
    canal: 'ambas',
    imagen: unsplash(IMG.accesorios),
  },
  // Fulanas — Belleza
  {
    comercio: 'e6df264f-6db6-42ed-b49c-aa580d3b08a2',
    categoria: 'Belleza',
    oferta: '30% OFF',
    titulo: '30% OFF en maquillaje',
    precio: 5600,
    anterior: 8000,
    canal: 'enlocal',
    imagen: unsplash(IMG.maquillaje),
  },
  // Nahuel — Indumentaria
  {
    comercio: '25795bd0-31dd-4e42-a26e-99899f4ff081',
    categoria: 'Indumentaria',
    oferta: '20% OFF',
    titulo: '20% OFF en tu primera compra online',
    precio: 8000,
    anterior: 10000,
    canal: 'online',
    imagen: unsplash(IMG.ropa),
  },
  {
    comercio: '25795bd0-31dd-4e42-a26e-99899f4ff081',
    categoria: 'Indumentaria',
    oferta: '3x2',
    titulo: '3x2 en remeras',
    precio: 6000,
    anterior: 9000,
    canal: 'enlocal',
    imagen: unsplash(IMG.remeras),
  },
  // El club GYM — Deportes
  {
    comercio: '51603b9f-1ad9-4184-946b-6307c037983a',
    categoria: 'Deportes',
    oferta: '2x1',
    titulo: '2x1 en pase mensual',
    precio: 12000,
    anterior: 24000,
    canal: 'enlocal',
    destacar: true,
    instagram: true,
    imagen: unsplash('1534438327276-14e5300c3a48'),
  },
  {
    comercio: '51603b9f-1ad9-4184-946b-6307c037983a',
    categoria: 'Deportes',
    oferta: '20% OFF',
    titulo: '20% OFF en inscripción',
    precio: 8000,
    anterior: 10000,
    canal: 'enlocal',
    imagen: unsplash(IMG.zapatillas),
  },
  {
    comercio: '51603b9f-1ad9-4184-946b-6307c037983a',
    categoria: 'Deportes',
    oferta: '10% OFF',
    titulo: '10% OFF en suplementos',
    precio: 9000,
    anterior: 10000,
    canal: 'ambas',
    imagen: unsplash('1693996045838-980674653385'),
  },
  // DIA — Hogar & Deco
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Hogar & Deco',
    oferta: '20% OFF',
    titulo: '20% OFF en deco',
    precio: 12000,
    anterior: 15000,
    canal: 'enlocal',
    imagen: unsplash(IMG.living),
  },
  // Fulanas — Entretenimiento
  {
    comercio: 'e6df264f-6db6-42ed-b49c-aa580d3b08a2',
    categoria: 'Entretenimiento',
    oferta: '2x1',
    titulo: '2x1 en entradas al cine',
    precio: 5000,
    anterior: 10000,
    canal: 'ambas',
    imagen: unsplash(IMG.cine),
  },
  // DIA — Movilidad & transporte
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Movilidad & transporte',
    oferta: '20% OFF',
    titulo: '20% OFF en service de bicis',
    precio: 16000,
    anterior: 20000,
    canal: 'enlocal',
    imagen: unsplash(IMG.bicis),
  },
  // DIA — Otros
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Otros',
    oferta: '2x1',
    titulo: '2x1 en ramos de flores',
    precio: 4500,
    anterior: 9000,
    canal: 'enlocal',
    exclusiva: true,
    imagen: unsplash('1639696194673-67b86204b885'),
  },

  // ===== PRUEBA · Café de la Plaza =====
  {
    comercioSlug: 'cafe-plaza',
    categoria: 'Café & Helado',
    oferta: '2x1',
    titulo: '2x1 en cafés de especialidad',
    precio: 2200,
    anterior: 4400,
    canal: 'enlocal',
    exclusiva: true,
    imagen: unsplash(IMG.cafe),
  },
  {
    comercioSlug: 'cafe-plaza',
    categoria: 'Café & Helado',
    oferta: '2x1',
    titulo: '2x1 en helados artesanales',
    precio: 2600,
    anterior: 5200,
    canal: 'enlocal',
    destacar: true,
    instagram: true,
    imagen: unsplash(IMG.helado),
  },
  {
    comercioSlug: 'cafe-plaza',
    categoria: 'Resto & Bar',
    oferta: '20% OFF',
    titulo: '20% OFF en desayunos y meriendas',
    precio: 3500,
    anterior: 4400,
    canal: 'ambas',
    imagen: unsplash(IMG.snacks),
  },
  {
    comercioSlug: 'cafe-plaza',
    categoria: 'Otros',
    oferta: '10% OFF',
    titulo: '10% OFF en merchandising',
    precio: 4500,
    anterior: 5000,
    canal: 'enlocal',
    imagen: unsplash(IMG.accesorios),
  },

  // ===== PRUEBA · Moda Tandil =====
  {
    comercioSlug: 'moda-tandil',
    categoria: 'Indumentaria',
    oferta: '50% OFF',
    titulo: '50% OFF en la segunda unidad',
    precio: 7500,
    anterior: 15000,
    canal: 'enlocal',
    destacar: true,
    instagram: true,
    exclusiva: true,
    imagen: unsplash(IMG.ropa),
  },
  {
    comercioSlug: 'moda-tandil',
    categoria: 'Indumentaria',
    oferta: '3x2',
    titulo: '3x2 en remeras básicas',
    precio: 6000,
    anterior: 9000,
    canal: 'enlocal',
    imagen: unsplash(IMG.remeras),
  },
  {
    comercioSlug: 'moda-tandil',
    categoria: 'Indumentaria',
    oferta: '20% OFF',
    titulo: '20% OFF en calzado urbano',
    precio: 16000,
    anterior: 20000,
    canal: 'ambas',
    imagen: unsplash(IMG.zapatillas),
  },
  {
    comercioSlug: 'moda-tandil',
    categoria: 'Indumentaria',
    oferta: '2x1',
    titulo: '2x1 en accesorios de moda',
    precio: 4500,
    anterior: 9000,
    canal: 'enlocal',
    imagen: unsplash(IMG.accesorios),
  },

  // ===== PRUEBA · Tecnología Express =====
  {
    comercioSlug: 'tecno-express',
    categoria: 'Electro',
    oferta: '30% OFF',
    titulo: '30% OFF en auriculares inalámbricos',
    precio: 28000,
    anterior: 40000,
    canal: 'ambas',
    destacar: true,
    instagram: true,
    imagen: unsplash(IMG.auriculares),
  },
  {
    comercioSlug: 'tecno-express',
    categoria: 'Electro',
    oferta: '20% OFF',
    titulo: '20% OFF en celulares seleccionados',
    precio: 160000,
    anterior: 200000,
    canal: 'enlocal',
    imagen: unsplash(IMG.auriculares),
  },
  {
    comercioSlug: 'tecno-express',
    categoria: 'Electro',
    oferta: '10% OFF',
    titulo: '10% OFF en smart TV',
    precio: 450000,
    anterior: 500000,
    canal: 'enlocal',
    imagen: unsplash(IMG.living),
  },
  {
    comercioSlug: 'tecno-express',
    categoria: 'Electro',
    oferta: '20% OFF',
    titulo: '20% OFF en accesorios gamer',
    precio: 16000,
    anterior: 20000,
    canal: 'enlocal',
    imagen: unsplash(IMG.auriculares),
  },

  // ===== PRUEBA · Bella Estética =====
  {
    comercioSlug: 'bella-estetica',
    categoria: 'Belleza',
    oferta: '50% OFF',
    titulo: '50% OFF en maquillaje',
    precio: 4000,
    anterior: 8000,
    canal: 'enlocal',
    destacar: true,
    instagram: true,
    exclusiva: true,
    imagen: unsplash(IMG.maquillaje),
  },
  {
    comercioSlug: 'bella-estetica',
    categoria: 'Belleza',
    oferta: '2x1',
    titulo: '2x1 en tratamientos faciales',
    precio: 15000,
    anterior: 30000,
    canal: 'enlocal',
    imagen: unsplash(IMG.maquillaje),
  },
  {
    comercioSlug: 'bella-estetica',
    categoria: 'Belleza',
    oferta: '30% OFF',
    titulo: '30% OFF en perfumes',
    precio: 14000,
    anterior: 20000,
    canal: 'ambas',
    imagen: unsplash(IMG.maquillaje),
  },
  {
    comercioSlug: 'bella-estetica',
    categoria: 'Belleza',
    oferta: '20% OFF',
    titulo: '20% OFF en productos capilares',
    precio: 8000,
    anterior: 10000,
    canal: 'enlocal',
    imagen: unsplash(IMG.maquillaje),
  },

  // ===== PRUEBA · Parrilla El Fogón =====
  {
    comercioSlug: 'parrilla-fogon',
    categoria: 'Resto & Bar',
    oferta: '20% OFF',
    titulo: '20% OFF en parrilla para dos',
    precio: 16000,
    anterior: 20000,
    canal: 'enlocal',
    destacar: true,
    instagram: true,
    imagen: unsplash(IMG.hamburguesa),
  },
  {
    comercioSlug: 'parrilla-fogon',
    categoria: 'Resto & Bar',
    oferta: '2x1',
    titulo: '2x1 en hamburguesas con papas',
    precio: 8000,
    anterior: 16000,
    canal: 'enlocal',
    imagen: unsplash(IMG.hamburguesa),
  },
  {
    comercioSlug: 'parrilla-fogon',
    categoria: 'Resto & Bar',
    oferta: '2x1',
    titulo: '2x1 en pizzas a la piedra',
    precio: 9000,
    anterior: 18000,
    canal: 'ambas',
    imagen: unsplash(IMG.pizza),
  },
  {
    comercioSlug: 'parrilla-fogon',
    categoria: 'Resto & Bar',
    oferta: '2x1',
    titulo: '2x1 en bebidas',
    precio: 2500,
    anterior: 5000,
    canal: 'enlocal',
    imagen: unsplash(IMG.gaseosas),
  },

  // ===== PRUEBA · Mercado Verde =====
  {
    comercioSlug: 'mercado-verde',
    categoria: 'Almacén & Super',
    oferta: '30% OFF',
    titulo: '30% OFF en productos naturales',
    precio: 3500,
    anterior: 5000,
    canal: 'enlocal',
    exclusiva: true,
    imagen: unsplash(IMG.snacks),
  },
  {
    comercioSlug: 'mercado-verde',
    categoria: 'Almacén & Super',
    oferta: '20% OFF',
    titulo: '20% OFF en almacén',
    precio: 4000,
    anterior: 5000,
    canal: 'ambas',
    imagen: unsplash(IMG.snacks),
  },
  {
    comercioSlug: 'mercado-verde',
    categoria: 'Almacén & Super',
    oferta: '2x1',
    titulo: '2x1 en bebidas',
    precio: 2500,
    anterior: 5000,
    canal: 'enlocal',
    imagen: unsplash(IMG.gaseosas),
  },
  {
    comercioSlug: 'mercado-verde',
    categoria: 'Almacén & Super',
    oferta: '30% OFF',
    titulo: '30% OFF en limpieza',
    precio: 3500,
    anterior: 5000,
    canal: 'ambas',
    imagen: unsplash(IMG.limpieza),
  },

  // ===== PRUEBA · Muebles & Hogar =====
  {
    comercioSlug: 'muebles-hogar',
    categoria: 'Hogar & Deco',
    oferta: '30% OFF',
    titulo: '30% OFF en muebles de living',
    precio: 70000,
    anterior: 100000,
    canal: 'enlocal',
    destacar: true,
    instagram: true,
    imagen: unsplash(IMG.living),
  },
  {
    comercioSlug: 'muebles-hogar',
    categoria: 'Hogar & Deco',
    oferta: '20% OFF',
    titulo: '20% OFF en deco',
    precio: 12000,
    anterior: 15000,
    canal: 'ambas',
    imagen: unsplash(IMG.living),
  },
  {
    comercioSlug: 'muebles-hogar',
    categoria: 'Hogar & Deco',
    oferta: '2x1',
    titulo: '2x1 en almohadones',
    precio: 8000,
    anterior: 16000,
    canal: 'enlocal',
    imagen: unsplash(IMG.living),
  },
  {
    comercioSlug: 'muebles-hogar',
    categoria: 'Hogar & Deco',
    oferta: '50% OFF',
    titulo: '50% OFF en lámparas',
    precio: 9000,
    anterior: 18000,
    canal: 'enlocal',
    imagen: unsplash(IMG.living),
  },

  // ===== PRUEBA · Diversión Tandil =====
  {
    comercioSlug: 'diversion-tandil',
    categoria: 'Entretenimiento',
    oferta: '2x1',
    titulo: '2x1 en entradas al cine',
    precio: 5000,
    anterior: 10000,
    canal: 'ambas',
    destacar: true,
    instagram: true,
    imagen: unsplash(IMG.cine),
  },
  {
    comercioSlug: 'diversion-tandil',
    categoria: 'Entretenimiento',
    oferta: '30% OFF',
    titulo: '30% OFF en bowling',
    precio: 6300,
    anterior: 9000,
    canal: 'enlocal',
    imagen: unsplash(IMG.cine),
  },
  {
    comercioSlug: 'diversion-tandil',
    categoria: 'Entretenimiento',
    oferta: '20% OFF',
    titulo: '20% OFF en escape room',
    precio: 16000,
    anterior: 20000,
    canal: 'enlocal',
    imagen: unsplash(IMG.cine),
  },
  {
    comercioSlug: 'diversion-tandil',
    categoria: 'Entretenimiento',
    oferta: '2x1',
    titulo: '2x1 en pochoclos',
    precio: 3000,
    anterior: 6000,
    canal: 'enlocal',
    imagen: unsplash(IMG.snacks),
  },

  // ===== PRUEBA · Ruedas Tandil =====
  {
    comercioSlug: 'ruedas-tandil',
    categoria: 'Movilidad & transporte',
    oferta: '20% OFF',
    titulo: '20% OFF en service de bicis',
    precio: 16000,
    anterior: 20000,
    canal: 'enlocal',
    instagram: true,
    exclusiva: true,
    imagen: unsplash(IMG.bicis),
  },
  {
    comercioSlug: 'ruedas-tandil',
    categoria: 'Movilidad & transporte',
    oferta: '30% OFF',
    titulo: '30% OFF en cascos y accesorios',
    precio: 7000,
    anterior: 10000,
    canal: 'enlocal',
    imagen: unsplash(IMG.bicis),
  },
  {
    comercioSlug: 'ruedas-tandil',
    categoria: 'Movilidad & transporte',
    oferta: '10% OFF',
    titulo: '10% OFF en cubiertas',
    precio: 18000,
    anterior: 20000,
    canal: 'ambas',
    imagen: unsplash(IMG.bicis),
  },
  {
    comercioSlug: 'ruedas-tandil',
    categoria: 'Movilidad & transporte',
    oferta: '2x1',
    titulo: '2x1 en revisión de frenos',
    precio: 8000,
    anterior: 16000,
    canal: 'enlocal',
    imagen: unsplash(IMG.bicis),
  },
];

async function findAuthUserByEmail(email) {
  const target = email.toLowerCase();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const found = data.users.find((u) => (u.email ?? '').toLowerCase() === target);
    if (found) return found;
    if (data.users.length < 1000) break;
  }
  return null;
}

async function ensureTestSeller() {
  let user = await findAuthUserByEmail(TEST_SELLER_EMAIL);
  if (!user) {
    const { data, error } = await sb.auth.admin.createUser({
      email: TEST_SELLER_EMAIL,
      password: `Prueba-${crypto.randomUUID()}-Aa1!`,
      email_confirm: true,
      user_metadata: { nombre: 'Comercios', apellido: 'De Prueba' },
    });
    if (error) throw error;
    user = data.user;
  }
  const { data: existingUsuario, error: userError } = await sb
    .from('usuario')
    .select('id,tipo')
    .eq('id', user.id)
    .maybeSingle();
  if (userError) throw userError;
  if (!existingUsuario) {
    const { error } = await sb.from('usuario').insert({
      id: user.id,
      nombre: 'Comercios',
      apellido: 'De Prueba',
      mail: TEST_SELLER_EMAIL,
      tipo: 'V',
    });
    if (error) throw error;
  } else if (existingUsuario.tipo !== 'V') {
    // El trigger de alta de usuario crea las cuentas nuevas como clientes;
    // para los comercios de prueba lo pasamos a vendedor.
    const { error } = await sb.from('usuario').update({ tipo: 'V' }).eq('id', user.id);
    if (error) throw error;
  }
  return user.id;
}

async function uploadTestLogo(slug) {
  const file = path.join(ROOT, 'scripts', 'seed-logos', `${slug}.png`);
  if (!fs.existsSync(file)) return null;
  const objectPath = `prueba-${slug}.png`;
  const { error } = await sb.storage.from('logos').upload(objectPath, fs.readFileSync(file), {
    contentType: 'image/png',
    upsert: true,
  });
  if (error) {
    console.warn(`No se pudo subir el logo de ${slug}: ${error.message}`);
    return null;
  }
  return objectPath;
}

async function ensureTestComercios(sellerId) {
  const { data: ciudad, error: ciudadError } = await sb
    .from('ciudad')
    .select('id')
    .eq('nombre', 'Tandil')
    .limit(1)
    .maybeSingle();
  if (ciudadError) throw ciudadError;
  if (!ciudad) throw new Error('No existe la ciudad Tandil en la base.');

  const map = new Map();
  for (const c of testComercios) {
    const { data: existing, error: existingError } = await sb
      .from('comercio')
      .select('id,logo_path')
      .eq('id_vendedor', sellerId)
      .eq('nombre', c.nombre)
      .maybeSingle();
    if (existingError) throw existingError;

    let comercioId = existing?.id;
    let logoPath = existing?.logo_path ?? null;

    if (!existing) {
      logoPath = await uploadTestLogo(c.slug);
      const { data: direccion, error: dirError } = await sb
        .from('direccion')
        .insert({
          id_ciudad: ciudad.id,
          calle: c.calle,
          nro: c.nro,
          localizacion: `SRID=4326;POINT(${c.lon} ${c.lat})`,
        })
        .select('id')
        .single();
      if (dirError) throw dirError;

      const { data: comercio, error: comError } = await sb
        .from('comercio')
        .insert({
          id_vendedor: sellerId,
          nombre: c.nombre,
          descripcion: c.descripcion,
          logo_path: logoPath,
          online: false,
          web: null,
        })
        .select('id')
        .single();
      if (comError) throw comError;
      comercioId = comercio.id;

      const { error: linkError } = await sb.from('comercio_direccion').insert({
        id_comercio: comercioId,
        id_direccion: direccion.id,
        es_principal: true,
        orden: 0,
      });
      if (linkError) throw linkError;
    } else if (!logoPath) {
      logoPath = await uploadTestLogo(c.slug);
      if (logoPath) {
        const { error } = await sb.from('comercio').update({ logo_path: logoPath }).eq('id', comercioId);
        if (error) throw error;
      }
    }

    const { count: horariosCount, error: horariosError } = await sb
      .from('comercio_horario')
      .select('id', { count: 'exact', head: true })
      .eq('id_comercio', comercioId);
    if (horariosError) throw horariosError;
    if (!horariosCount) {
      const rows = [1, 2, 3, 4, 5, 6, 7].map((dia) => ({
        id_comercio: comercioId,
        dia,
        apertura: '09:00:00',
        cierre: '20:00:00',
      }));
      const { error } = await sb.from('comercio_horario').insert(rows);
      if (error) throw error;
    }

    map.set(c.slug, comercioId);
  }
  return map;
}

async function getTestCommerces(sellerId) {
  const found = new Map();
  if (sellerId) {
    const { data, error } = await sb
      .from('comercio')
      .select('id,nombre,logo_path')
      .eq('id_vendedor', sellerId);
    if (error) throw error;
    for (const c of data ?? []) found.set(c.id, c);
  }
  const { data: byName, error: byNameError } = await sb
    .from('comercio')
    .select('id,nombre,logo_path')
    .like('nombre', `${PREFIX}%`);
  if (byNameError) throw byNameError;
  for (const c of byName ?? []) found.set(c.id, c);
  return [...found.values()];
}

async function deletePromos(ids) {
  if (!ids.length) return 0;
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const { error: pubError } = await sb.from('promo_publicacion').delete().in('id_promo', chunk);
    if (pubError) throw pubError;
    const { error: imgError } = await sb.from('promo_imagen').delete().in('id_promo', chunk);
    if (imgError) throw imgError;
    const { error: filterError } = await sb.from('promo_filtro').delete().in('id_promo', chunk);
    if (filterError) throw filterError;
    const { error: promoError } = await sb.from('promo').delete().in('id', chunk);
    if (promoError) throw promoError;
  }
  return ids.length;
}

async function clean() {
  const authUser = await findAuthUserByEmail(TEST_SELLER_EMAIL);
  const { data: usuarioTest } = await sb
    .from('usuario')
    .select('id')
    .eq('mail', TEST_SELLER_EMAIL)
    .maybeSingle();
  const sellerId = authUser?.id ?? usuarioTest?.id ?? null;

  // Promos de prueba: las que tienen prefijo, más cualquier promo de los
  // comercios de prueba (aunque se haya editado el nombre).
  const testComs = await getTestCommerces(sellerId);
  const testComIds = new Set(testComs.map((c) => c.id));

  const { data: allPromos, error: promosError } = await sb.from('promo').select('id,nombre,id_comercio');
  if (promosError) throw promosError;
  const promosToDelete = (allPromos ?? [])
    .filter((p) => (p.nombre ?? '').startsWith(PREFIX) || testComIds.has(p.id_comercio))
    .map((p) => p.id);
  const deletedPromos = await deletePromos(promosToDelete);

  // Comercios de prueba + sus datos dependientes
  const dirIds = [];
  const logoPaths = [];
  for (const c of testComs) {
    const { data: links } = await sb
      .from('comercio_direccion')
      .select('id_direccion')
      .eq('id_comercio', c.id);
    for (const row of links ?? []) dirIds.push(row.id_direccion);
    if (c.logo_path) logoPaths.push(c.logo_path);
    const { error: contError } = await sb.from('comercio_contacto').delete().eq('id_comercio', c.id);
    if (contError) throw contError;
    const { error: horError } = await sb.from('comercio_horario').delete().eq('id_comercio', c.id);
    if (horError) throw horError;
    const { error: comError } = await sb.from('comercio').delete().eq('id', c.id);
    if (comError) throw comError;
  }
  for (let i = 0; i < dirIds.length; i += 100) {
    const { error } = await sb.from('direccion').delete().in('id', dirIds.slice(i, i + 100));
    if (error) throw error;
  }
  const storageLogos = logoPaths.filter((p) => typeof p === 'string' && !/^https?:\/\//i.test(p));
  if (storageLogos.length) {
    await sb.storage.from('logos').remove(storageLogos).catch(() => {});
  }

  // Vendedor de prueba
  if (sellerId) {
    await sb.from('usuario').delete().eq('id', sellerId);
    if (authUser?.id) await sb.auth.admin.deleteUser(authUser.id).catch(() => {});
  }

  console.log(`Borradas ${deletedPromos} promos y ${testComs.length} comercios de prueba.`);
}

async function crearPromo(item, comercioId, catId, ofertaId, nuevasId) {
  const categoria = catId.get(item.categoria);
  const oferta = ofertaId.get(item.oferta);
  if (!categoria || !oferta) {
    throw new Error(`Falta categoría u oferta: ${item.categoria} / ${item.oferta}`);
  }

  const { data: promo, error: promoError } = await sb
    .from('promo')
    .insert({
      id_comercio: comercioId,
      nombre: `${PREFIX}${item.titulo}`,
      descripcion: TEST_DESC,
      precio: item.precio,
      precio_anterior: item.anterior,
      estado: 'ACTIVE',
      exclusiva: !!item.exclusiva,
      id_categoria: categoria,
      id_oferta: oferta,
      oferta_personalizada: null,
      canal: item.canal,
      dias_modo: null,
      dias_semana: null,
      dias_fechas: null,
    })
    .select('id')
    .single();
  if (promoError) throw promoError;

  const { error: imageError } = await sb.from('promo_imagen').insert({
    id_promo: promo.id,
    path: item.imagen,
    orden: 0,
  });
  if (imageError) throw imageError;

  const { error: pubError } = await sb.from('promo_publicacion').insert({
    id_promo: promo.id,
    id_plan_publicacion: null,
    id_suscripcion: null,
    id_orden_item: null,
    inicio,
    fin,
    destacar: !!item.destacar,
    publicar_instagram: !!item.instagram,
    precio_base: 0,
    precio_adicionales: 0,
    precio_total: 0,
    estado: 'ACTIVE',
    fechas: days,
    destacar_fechas: item.destacar ? days : [],
    instagram_fechas: item.instagram ? days : [],
  });
  if (pubError) throw pubError;

  if (nuevasId) {
    const { error: filtroError } = await sb
      .from('promo_filtro')
      .insert({ id_promo: promo.id, id_filtro: nuevasId });
    if (filtroError && filtroError.code !== '23505') throw filtroError;
  }
}

async function main() {
  if (process.argv.includes('--clean')) {
    await clean();
    return;
  }

  const { data: existing, error: existingError } = await sb
    .from('promo')
    .select('id')
    .like('nombre', `${PREFIX}%`)
    .limit(1);
  if (existingError) throw existingError;
  if (existing?.length) {
    console.log('Ya hay promos de prueba. Corré con --clean antes de volver a cargarlas.');
    return;
  }

  const { data: cats, error: catsError } = await sb.from('categoria').select('id,nombre');
  if (catsError) throw catsError;
  const { data: ofertas, error: ofertasError } = await sb.from('oferta').select('id,nombre');
  if (ofertasError) throw ofertasError;
  const { data: nuevas, error: nuevasError } = await sb
    .from('filtros')
    .select('id')
    .eq('slug', 'nuevas')
    .maybeSingle();
  if (nuevasError) throw nuevasError;

  const catId = new Map(cats.map((c) => [c.nombre, c.id]));
  const ofertaId = new Map(ofertas.map((o) => [o.nombre, o.id]));
  const nuevasId = nuevas?.id ?? null;

  // Vendedor y comercios de prueba
  const sellerId = await ensureTestSeller();
  const comerciosBySlug = await ensureTestComercios(sellerId);

  let creadas = 0;
  for (const item of seed) {
    const comercioId = item.comercio ?? comerciosBySlug.get(item.comercioSlug);
    if (!comercioId) throw new Error(`Comercio no encontrado para la promo: ${item.titulo}`);
    await crearPromo(item, comercioId, catId, ofertaId, nuevasId);
    creadas++;
  }

  const { data: visibles, error: visiblesError } = await sb.rpc('promosapp_card_base', {
    p_ciudad: 'Tandil',
  });
  if (visiblesError) throw visiblesError;
  console.log(
    `Creados ${testComercios.length} comercios de prueba y ${creadas} promos de prueba en Tandil (${days[0]} a ${days[days.length - 1]}).`,
  );
  console.log(`Visibles ahora en la Home: ${visibles?.length ?? 0}.`);
  console.log(`Para borrarlos: node scripts/seed-promos-prueba.mjs --clean`);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
