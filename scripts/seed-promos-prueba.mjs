/**
 * Carga promos de prueba en Tandil para ver la Home y el mapa con datos.
 *
 *   node scripts/seed-promos-prueba.mjs
 *   node scripts/seed-promos-prueba.mjs --clean
 *
 * Las promos llevan el prefijo "PRUEBA · " y una descripción fija para poder
 * borrarlas sin tocar las promos reales. `--clean` elimina solo esas filas.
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

const imageBase = `${URL_}/storage/v1/object/public/categorias`;
const img = (name) => `${imageBase}/${name}`;

const seed = [
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47', // DIA
    categoria: 'Almacén & Super',
    oferta: '2x1',
    titulo: '2x1 en gaseosas',
    precio: 2500,
    anterior: 5000,
    canal: 'enlocal',
    imagen: img('Almacenysuper.webp'),
  },
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Almacén & Super',
    oferta: '30% OFF',
    titulo: '30% OFF en limpieza',
    precio: 3500,
    anterior: 5000,
    canal: 'ambas',
    imagen: img('Almacenysuper.webp'),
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
    imagen: img('Almacenysuper.webp'),
  },
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Café & Helado',
    oferta: '2x1',
    titulo: '2x1 en café',
    precio: 1800,
    anterior: 3600,
    canal: 'enlocal',
    imagen: img('cafeyhelado.webp'),
  },
  {
    comercio: '0e78f495-e54d-4eed-a83a-b10dde85ce47',
    categoria: 'Electro',
    oferta: '20% OFF',
    titulo: '20% OFF en electro',
    precio: 40000,
    anterior: 50000,
    canal: 'ambas',
    imagen: img('Electro.webp'),
  },
  {
    comercio: 'e6df264f-6db6-42ed-b49c-aa580d3b08a2', // Fulanas
    categoria: 'Indumentaria',
    oferta: '50% OFF',
    titulo: '50% OFF en prendas seleccionadas',
    precio: 7500,
    anterior: 15000,
    canal: 'enlocal',
    imagen: img('indumentaria.webp'),
  },
  {
    comercio: 'e6df264f-6db6-42ed-b49c-aa580d3b08a2',
    categoria: 'Indumentaria',
    oferta: '2x1',
    titulo: '2x1 en accesorios',
    precio: 4000,
    anterior: 8000,
    canal: 'ambas',
    imagen: img('indumentaria.webp'),
  },
  {
    comercio: '25795bd0-31dd-4e42-a26e-99899f4ff081', // Nahuel
    categoria: 'Indumentaria',
    oferta: '20% OFF',
    titulo: '20% OFF en tu primera compra',
    precio: 8000,
    anterior: 10000,
    canal: 'enlocal',
    imagen: img('indumentaria.webp'),
  },
  {
    comercio: '25795bd0-31dd-4e42-a26e-99899f4ff081',
    categoria: 'Indumentaria',
    oferta: '3x2',
    titulo: '3x2 en remeras',
    precio: 6000,
    anterior: 9000,
    canal: 'enlocal',
    imagen: img('indumentaria.webp'),
  },
  {
    comercio: '51603b9f-1ad9-4184-946b-6307c037983a', // El club GYM
    categoria: 'Deportes',
    oferta: '2x1',
    titulo: '2x1 en pase mensual',
    precio: 12000,
    anterior: 24000,
    canal: 'enlocal',
    destacar: true,
    instagram: true,
    imagen: img('deportes2.webp'),
  },
  {
    comercio: '51603b9f-1ad9-4184-946b-6307c037983a',
    categoria: 'Deportes',
    oferta: '20% OFF',
    titulo: '20% OFF en inscripción',
    precio: 8000,
    anterior: 10000,
    canal: 'enlocal',
    imagen: img('deportes2.webp'),
  },
  {
    comercio: '51603b9f-1ad9-4184-946b-6307c037983a',
    categoria: 'Deportes',
    oferta: '10% OFF',
    titulo: '10% OFF en suplementos',
    precio: 9000,
    anterior: 10000,
    canal: 'ambas',
    imagen: img('deportes2.webp'),
  },
];

async function clean() {
  const { data: promos, error } = await sb
    .from('promo')
    .select('id,nombre')
    .like('nombre', `${PREFIX}%`)
    .eq('descripcion', TEST_DESC);
  if (error) throw error;
  if (!promos?.length) {
    console.log('No hay promos de prueba para borrar.');
    return;
  }
  const ids = promos.map((p) => p.id);
  const { error: pubError } = await sb.from('promo_publicacion').delete().in('id_promo', ids);
  if (pubError) throw pubError;
  const { error: imgError } = await sb.from('promo_imagen').delete().in('id_promo', ids);
  if (imgError) throw imgError;
  const { error: filterError } = await sb.from('promo_filtro').delete().in('id_promo', ids);
  if (filterError) throw filterError;
  const { error: promoError } = await sb.from('promo').delete().in('id', ids);
  if (promoError) throw promoError;
  console.log(`Borradas ${ids.length} promos de prueba.`);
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
    .eq('descripcion', TEST_DESC)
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

  let creadas = 0;
  for (const item of seed) {
    const categoria = catId.get(item.categoria);
    const oferta = ofertaId.get(item.oferta);
    if (!categoria || !oferta) {
      throw new Error(`Falta categoría u oferta: ${item.categoria} / ${item.oferta}`);
    }

    const { data: promo, error: promoError } = await sb
      .from('promo')
      .insert({
        id_comercio: item.comercio,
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

    if (nuevas?.id) {
      const { error: filtroError } = await sb
        .from('promo_filtro')
        .insert({ id_promo: promo.id, id_filtro: nuevas.id });
      if (filtroError && filtroError.code !== '23505') throw filtroError;
    }

    creadas++;
  }

  const { data: visibles, error: visiblesError } = await sb.rpc('promosapp_card_base', {
    p_ciudad: 'Tandil',
  });
  if (visiblesError) throw visiblesError;
  console.log(`Creadas ${creadas} promos de prueba en Tandil (${days[0]} a ${days[days.length - 1]}).`);
  console.log(`Visibles ahora en la Home: ${visibles?.length ?? 0}.`);
  console.log(`Para borrarlas: node scripts/seed-promos-prueba.mjs --clean`);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
