/**
 * Carga el catálogo de ciudades de la República Argentina en Supabase.
 *
 *   node scripts/seed-ciudades.mjs
 *
 * Lee `supabase/seeds/ciudades_argentina.csv` (datos oficiales de la API
 * Georef de datos.gob.ar: https://apis.datos.gob.ar/georef/api/v2.0/localidades.csv)
 * y hace upsert de `pais` -> `provincia` -> `ciudad`. Es idempotente: se puede
 * re-correr sin duplicar nada, porque `ciudad` tiene única (id_provincia, nombre)
 * y además se compara contra lo que ya hay sin distinguir acentos ni
 * mayúsculas.
 *
 * Usa `SUPABASE_SERVICE_ROLE_KEY` de `.env`, así que saltea RLS. Corrélo una vez
 * después de aplicar las migraciones en un entorno nuevo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CSV = path.join(ROOT, 'supabase', 'seeds', 'ciudades_argentina.csv');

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

function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c === '\r') { /* skip */ } else f += c;
  }
  if (f.length || row.length) { row.push(f); rows.push(row); }
  return rows;
}

const env = { ...loadEnv(path.join(ROOT, '.env')), ...loadEnv(path.join(ROOT, '.env.local')) };
const URL_ = env.PUBLIC_SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;

if (!URL_ || !KEY) {
  console.error('Falta PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env / .env.local');
  process.exit(1);
}
if (!fs.existsSync(CSV)) {
  console.error(`No existe ${CSV}`);
  process.exit(1);
}

async function rest(pathname, init = {}) {
  const res = await fetch(`${URL_}/rest/v1/${pathname}`, {
    ...init,
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      ...init.headers,
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${init.method ?? 'GET'} ${pathname} -> ${res.status}: ${body.slice(0, 400)}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const BATCH = 800;

// PostgREST corta las respuestas a 1000 filas (config `max-rows`, no se puede
// subir con `limit`), así que todo lo que se lee completo se pagina.
async function fetchAll(table, select) {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await rest(`${table}?select=${select}&limit=1000&offset=${offset}`);
    out.push(...page);
    if (page.length < 1000) break;
  }
  return out;
}

// Mismo criterio que `promosapp_normalize` en la base: sin acentos ni
// mayúsculas. Cubre los casos en los que la fila ya existe con otra grafía
// (`on conflict` solo matchea texto idéntico).
const norm = (s) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const rows = parseCSV(fs.readFileSync(CSV, 'utf8'));
rows.shift();
const csv = rows
  .filter((r) => r.length === 2 && r[0] && r[1])
  .map(([provincia, ciudad]) => ({ provincia, ciudad }));

console.log(`seed: ${csv.length} filas de ${new Set(csv.map((c) => c.provincia)).size} provincias`);

// 1. País
let pais = (await rest('pais?nombre=eq.Argentina&select=id'))[0];
if (!pais) {
  pais = (await rest('pais', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify([{ nombre: 'Argentina' }]),
  }))[0];
  console.log('creó el país Argentina');
}

// 2. Provincias: trae las que ya están y sube las que faltan.
const existentes = await rest(
  `provincia?id_pais=eq.${pais.id}&select=id,nombre`,
);
const provinciaId = new Map(existentes.map((p) => [p.nombre, p.id]));

const faltantes = [...new Set(csv.map((c) => c.provincia))]
  .filter((n) => !provinciaId.has(n))
  .map((nombre) => ({ id_pais: pais.id, nombre }));

if (faltantes.length) {
  const creadas = await rest('provincia', {
    method: 'POST',
    headers: { Prefer: 'return=representation,resolution=merge-duplicates' },
    body: JSON.stringify(faltantes),
  });
  for (const p of creadas) provinciaId.set(p.nombre, p.id);
  console.log(`provincias nuevas: ${creadas.length} (${creadas.map((p) => p.nombre).join(', ')})`);
}
console.log(`provincias totales: ${provinciaId.size}`);

// 3. Ciudades: se leen las que ya hay para no duplicar por diferencia de
// mayúsculas o acentos (`on conflict` solo cubre el texto idéntico), y después
// se suben las que faltan.
const existentesCiudades = await fetchAll('ciudad', 'id_provincia,nombre');
const provinciaNombre = new Map([...provinciaId].map(([n, id]) => [id, n]));
const yaCargadas = new Set(
  existentesCiudades.map((c) => norm(`${provinciaNombre.get(c.id_provincia) ?? ''}||${c.nombre}`)),
);

const payload = csv
  .filter((c) => provinciaId.has(c.provincia))
  .filter((c) => !yaCargadas.has(norm(`${c.provincia}||${c.ciudad}`)))
  .map((c) => ({ id_provincia: provinciaId.get(c.provincia), nombre: c.ciudad }));

console.log(`ya estaban: ${csv.length - payload.length}`);

let enviadas = 0;
for (let i = 0; i < payload.length; i += BATCH) {
  const lote = payload.slice(i, i + BATCH);
  await rest(`ciudad?on_conflict=id_provincia,nombre`, {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates' },
    body: JSON.stringify(lote),
  });
  enviadas += lote.length;
  process.stdout.write(`\r  enviadas ${Math.min(i + BATCH, payload.length)}/${payload.length}`);
}

const ciudades = await fetchAll('ciudad', 'id_provincia');
console.log(`\nenviadas: ${enviadas}`);
console.log(`ciudades en la base: ${ciudades.length} (antes: ${existentesCiudades.length}, nuevas: ${ciudades.length - existentesCiudades.length})`);
console.log(`provincias con ciudades: ${new Set(ciudades.map((r) => r.id_provincia)).size}`);
