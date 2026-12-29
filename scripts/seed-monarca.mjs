/**
 * Crea/actualiza el comercio Monarca (Tandil) y scrapea sus promociones desde
 * https://web.monarcadigital.com.ar/.
 *
 *   node scripts/seed-monarca.mjs
 *
 * - Crea (si no existe) el usuario vendedor `monarca@promosapp.test`.
 * - Carga el comercio, dirección, logo, contacto y horarios de la sucursal
 *   Av. Colón 1150.
 * - Importa todas las promociones de productos vigentes en la web
 *   (`/api/products/search?hasPromotion=true`) como promos publicadas, con su
 *   precio anterior/promocional, oferta, imagen y fechas de vigencia.
 * - Importa las promos bancarias publicadas en `/promociones-bancarias-efectivo`
 *   a la tabla `promo_bancaria`.
 *
 * Requiere `PUBLIC_SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en `.env`.
 * La contraseña del vendedor se puede pasar por `MONARCA_SELLER_PASSWORD`; si
 * no, se genera una al crear el usuario.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://web.monarcadigital.com.ar';
const SELLER_EMAIL = process.env.MONARCA_SELLER_EMAIL || 'monarca@promosapp.test';
const SELLER_PASSWORD = process.env.MONARCA_SELLER_PASSWORD || null;
const BANCOS_BASES_URL = 'https://monarcadigital.com.ar/bases-y-condiciones';

const COMERCIO = {
  nombre: 'Monarca',
  descripcion: 'Supermercado familiar de Tandil desde 1977. Envío gratis en todo Tandil.',
  web: `${SITE}/`,
  calle: 'Av. Colón',
  nro: '1150',
  codigoPostal: '7000',
  lat: -37.3175642,
  lon: -59.1347078,
};

const CONTACTOS = [
  { tipo: 'WHATSAPP', valor: '5492494335502' },
  { tipo: 'INSTAGRAM', valor: '@supermercadosmonarca' },
  { tipo: 'FACEBOOK', valor: 'https://www.facebook.com/supermercadosmonarca' },
  { tipo: 'WEBSITE', valor: `${SITE}/` },
  { tipo: 'EMAIL', valor: 'clientes@monarca.com.ar' },
];

// Lunes a sábado 8:30 a 21:30; domingos y feriados 9:00 a 21:30 (Av. Colón 1150).
const HORARIOS = [
  ...[1, 2, 3, 4, 5, 6].map((dia) => ({ dia, apertura: '08:30:00', cierre: '21:30:00' })),
  { dia: 7, apertura: '09:00:00', cierre: '21:30:00' },
];

// Textos extraídos de las creatividades de /promociones-bancarias-efectivo.
const BANK_PROMO_COPY = {
  'Cuenta DNI': {
    slug: 'cuenta-dni',
    titulo: '20% de descuento con Cuenta DNI',
    condiciones:
      'Lunes a viernes. Pagando con clave Cuenta DNI. Tope de reintegro: $6.000 por semana.',
  },
  Monarca: {
    slug: 'monarca',
    titulo: '10% de descuento para jubilados y mayores de 65 años',
    condiciones:
      'Todos los martes. Pagando en efectivo en nuestras sucursales. No válido para compras por Monarca App ni online.',
  },
  ICBC: {
    slug: 'icbc',
    titulo: '20% de descuento con ICBC',
    condiciones:
      'Todos los martes. Tope de reintegro: $10.000 por semana. Pagando a través de MODO o Mobile Banking con tarjetas de crédito VISA o Mastercard, Débito o Crédito y dinero en cuenta.',
  },
  Credicoop: {
    slug: 'banco-credicoop',
    titulo: '20% de descuento con Banco Credicoop',
    condiciones:
      'Todos los miércoles. Tope de reintegro: $10.000 por semana. Pagando a través de QR o Móvil Credicoop con tarjetas CABAL.',
  },
  Elebar: {
    slug: 'elebar',
    titulo: '20% de descuento con Elebar',
    condiciones:
      'Todos los sábados. Tope de reintegro: $10.000 por mes. Pagando con tarjeta de crédito.',
  },
  Favacard: {
    slug: 'favacard',
    titulo: '3 cuotas sin interés con Favacard',
    condiciones: 'Todos los días. Pagando con tarjeta de crédito Favacard.',
  },
  NaranjaX: {
    slug: 'naranja-x',
    titulo: 'Plan Z: 3 cuotas sin interés con Naranja X',
    condiciones: 'Todos los días. Pagando con tarjeta Naranja X. 3 cuotas sin interés (Plan Z).',
  },
};

const DIAS_ORDEN = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'todos', 'domingo'];

// El comercio NO tiene categoría: cada promo tiene la suya. Traducimos la
// categoría raíz de Monarca (la de la estructura de su catálogo) a las
// categorías de PromosApp, así un mismo comercio tiene promos en varias.
const TOP_CATEGORY_TO_APP = {
  ALMACEN: 'Almacén & Super',
  'BEBES Y NIÑOS': 'Almacén & Super',
  'BEBIDAS CON ALCOHOL': 'Resto & Bar',
  'BEBIDAS SIN ALCOHOL': 'Almacén & Super',
  CARNICERIA: 'Almacén & Super',
  DESAYUNO: 'Almacén & Super',
  FIAMBRERIA: 'Almacén & Super',
  'FRUTAS Y VERDURAS': 'Almacén & Super',
  KIOSCO: 'Almacén & Super',
  LACTEOS: 'Almacén & Super',
  LIMPIEZA: 'Hogar & Deco',
  MASCOTAS: 'Almacén & Super',
  PANADERIA: 'Almacén & Super',
  PAPELES: 'Hogar & Deco',
  PERFUMERIA: 'Belleza',
  'PRODUCTOS DE FIESTA': 'Almacén & Super',
  'PRODUCTOS FRESCOS': 'Almacén & Super',
};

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
const SUPABASE_URL = env.PUBLIC_SUPABASE_URL;
const SERVICE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Falta PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env / .env.local');
  process.exit(1);
}
const sb = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0', accept: 'application/json' } });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  return res.json();
}

async function scrapeProducts() {
  const all = [];
  for (let page = 0; page < 100; page++) {
    const data = await fetchJson(`${SITE}/api/products/search?page=${page}&query=&size=100&hasPromotion=true`);
    const content = data.products?.content ?? [];
    all.push(...content);
    const totalPages = data.products?.totalPages ?? 1;
    if (page + 1 >= totalPages) break;
  }
  return all;
}

async function scrapeBankDiscounts() {
  const data = await fetchJson(`${SITE}/api/bank-discounts`);
  const unique = new Map();
  for (const entries of Object.values(data)) {
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      if (entry?.id && !unique.has(entry.id)) unique.set(entry.id, entry);
    }
  }
  const orderOf = (entry) => {
    const idx = (entry.days ?? []).map((d) => DIAS_ORDEN.indexOf(d)).filter((n) => n >= 0);
    return idx.length ? Math.min(...idx) : 99;
  };
  return [...unique.values()].sort((a, b) => orderOf(a) - orderOf(b));
}

async function scrapeCategoryTree() {
  const data = await fetchJson(`${SITE}/api/categories/struct?version=0`);
  return data.categories ?? [];
}

/** Devuelve el nombre de la categoría raíz de Monarca para una subcategoría. */
function makeTopCategoryResolver(categoriesStruct) {
  const byId = new Map(categoriesStruct.map((c) => [c.id, c]));
  return (category) => {
    const fallbackName = category?.description ?? '';
    // La API de estructura no siempre incluye las categorías hoja: si el id
    // falta, arrancamos con los datos que trae el producto (incluido parentId)
    // para poder subir igual hasta la raíz.
    let current = category?.id != null
      ? (byId.get(category.id) ?? {
          id: category.id,
          parentId: category.parentId,
          description: fallbackName,
        })
      : null;
    const seen = new Set();
    while (current && current.parentId != null && byId.has(current.parentId) && !seen.has(current.id)) {
      seen.add(current.id);
      current = byId.get(current.parentId);
    }
    return current?.description ?? fallbackName;
  };
}

function sentenceCase(value) {
  const clean = String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function money(value) {
  const n = Number(value);
  const fmt = new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: Number.isInteger(n) ? 0 : 2,
  });
  return fmt.format(n);
}

function round2(value) {
  return Math.round(Number(value) * 100) / 100;
}

function parseSiteDate(raw) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(String(raw ?? '').trim());
  if (!m) throw new Error(`Fecha inválida de Monarca: ${raw}`);
  const [, dd, mm, yyyy, hh, mi, ss] = m;
  return {
    date: `${yyyy}-${mm}-${dd}`,
    iso: `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}-03:00`,
  };
}

function datesBetween(startDate, endDate) {
  const out = [];
  const cur = new Date(`${startDate}T12:00:00Z`);
  const end = new Date(`${endDate}T12:00:00Z`);
  if (Number.isNaN(cur.getTime()) || Number.isNaN(end.getTime()) || cur > end) {
    throw new Error(`Rango de fechas inválido: ${startDate} -> ${endDate}`);
  }
  while (cur <= end) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

function formatDate(date) {
  const [yyyy, mm, dd] = date.split('-');
  return `${dd}/${mm}/${yyyy}`;
}

function truncate(text, max) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

function uuidFrom(seed) {
  const h = crypto.createHash('sha1').update(seed).digest('hex');
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function getOfferInfo(product, promotion) {
  const name = sentenceCase(product.description);
  const brand = sentenceCase(product.brand);
  const label = [name, brand].filter(Boolean).join(' ');
  const pct = Number(promotion.percentageOff);

  if (promotion.type === 'PERCENTAGE_OFF') {
    return {
      badge: `${pct}% OFF`,
      title: `${pct}% OFF en ${label}`,
      price: Number(promotion.unitPrice),
      priceNote: 'Precio promocional',
    };
  }
  if (promotion.type === 'PERCENTAGE_N_OFF') {
    return {
      badge: `2DA AL ${pct}% OFF`,
      title: `2da unidad al ${pct}% OFF en ${label}`,
      price: Number(promotion.unitPrice),
      priceNote: 'Precio promocional por unidad (comprando 2)',
    };
  }
  if (promotion.type === 'NXM') {
    const qty = Number(promotion.productQuantity) || 2;
    const pay = Number(promotion.quantityToBill) || Math.max(1, qty - 1);
    return {
      badge: `${qty}x${pay}`,
      title: `${qty}x${pay} en ${label}`,
      price: Number(promotion.unitPrice),
      priceNote: `Precio promocional por unidad (llevando ${qty}, pagando ${pay})`,
    };
  }
  if (promotion.type === 'PXQ') {
    return {
      badge: 'PRECIO ESPECIAL',
      title: `Precio especial en ${label}`,
      price: Number(promotion.totalPrice),
      priceNote: 'Precio promocional',
    };
  }
  throw new Error(`Tipo de promoción desconocido: ${promotion.type}`);
}

function buildPromoRows(products, topCategoryOf, appCategoryIdByName) {
  const rows = [];
  for (const product of products) {
    const topCategory = topCategoryOf(product.category);
    const appCategoryName = TOP_CATEGORY_TO_APP[topCategory] ?? 'Almacén & Super';
    const appCategoryId = appCategoryIdByName.get(appCategoryName);
    if (!appCategoryId) throw new Error(`Falta la categoría de PromosApp: ${appCategoryName}`);

    for (const promotion of product.promotions ?? []) {
      const start = parseSiteDate(promotion.fromDate);
      const end = parseSiteDate(promotion.dateTo);
      const offer = getOfferInfo(product, promotion);
      const originalPrice = round2(product.price);
      const promoPrice = round2(Math.min(offer.price, originalPrice));
      if (!Number.isFinite(promoPrice) || promoPrice <= 0) {
        throw new Error(`Precio inválido para producto ${product.id} / promo ${promotion.id}`);
      }

      const brand = String(product.brand ?? '').trim();
      const presentation = String(product.presentation ?? '').trim();
      const productText = `${String(product.description ?? '').trim()}${brand ? ` · ${brand}` : ''}${
        presentation ? ` · ${presentation}` : ''
      }`;
      const vigencia = `Vigencia: del ${formatDate(start.date)} al ${formatDate(end.date)}.`;
      const precio = `${offer.priceNote}: ${money(promoPrice)}${
        originalPrice > promoPrice ? ` (antes ${money(originalPrice)})` : ''
      }.`;
      const content = String(promotion.content ?? '').trim();
      const description = [
        content ? `${sentenceCase(content)}.` : '',
        `${productText}.`,
        precio,
        vigencia,
        'Promoción publicada en monarcadigital.com.ar.',
      ]
        .filter(Boolean)
        .join(' ');

      const id = uuidFrom(`monarca:producto:${product.id}:promo:${promotion.id}`);
      rows.push({
        id,
        productId: product.id,
        promotionId: promotion.id,
        siteCategory: topCategory,
        appCategoryName,
        promo: {
          id,
          id_comercio: null, // se completa luego
          nombre: truncate(offer.title, 120),
          descripcion: description,
          precio: promoPrice,
          precio_anterior: originalPrice > promoPrice ? originalPrice : null,
          estado: 'PUBLISHED',
          exclusiva: false,
          id_categoria: appCategoryId,
          id_oferta: null,
          oferta_personalizada: offer.badge,
          canal: 'ambas',
          dias_modo: null,
          dias_semana: null,
          dias_fechas: null,
        },
        imagen: {
          id_promo: id,
          path: product.featuredImage?.path ?? null,
          orden: 0,
        },
        publicacion: {
          id_promo: id,
          id_plan_publicacion: null,
          id_suscripcion: null,
          id_orden_item: null,
          inicio: start.iso,
          fin: end.iso,
          fechas: datesBetween(start.date, end.date),
          destacar: false,
          publicar_instagram: false,
          destacar_fechas: [],
          instagram_fechas: [],
          precio_base: 0,
          precio_adicionales: 0,
          precio_total: 0,
          estado: 'CONFIRMED',
        },
      });
    }
  }
  return rows;
}

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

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

async function ensureSeller() {
  let user = await findAuthUserByEmail(SELLER_EMAIL);
  if (!user) {
    const password = SELLER_PASSWORD || `Monarca-${crypto.randomUUID()}-Aa1!`;
    const { data, error } = await sb.auth.admin.createUser({
      email: SELLER_EMAIL,
      password,
      email_confirm: true,
      user_metadata: { nombre: 'Monarca', apellido: 'Supermercados' },
    });
    if (error) throw error;
    user = data.user;
    console.log(`Usuario vendedor creado: ${SELLER_EMAIL} / contraseña: ${password}`);
  }

  const { data: existente, error: usuarioError } = await sb
    .from('usuario')
    .select('id')
    .eq('id', user.id)
    .maybeSingle();
  if (usuarioError) throw usuarioError;

  if (!existente) {
    const { error } = await sb.from('usuario').insert({
      id: user.id,
      nombre: 'Monarca',
      apellido: 'Supermercados',
      mail: SELLER_EMAIL,
      tipo: 'V',
    });
    if (error) throw error;
  } else {
    const { error } = await sb
      .from('usuario')
      .update({ nombre: 'Monarca', apellido: 'Supermercados', mail: SELLER_EMAIL, tipo: 'V' })
      .eq('id', user.id);
    if (error) throw error;
  }
  return user.id;
}

async function uploadLogo(bankEntries) {
  const monarcaBank = bankEntries.find((b) => String(b.bank ?? '').trim().toLowerCase() === 'monarca');
  const imageUrl = monarcaBank?.imageUrl;
  if (!imageUrl) throw new Error('No encontré el logo de Monarca en /api/bank-discounts');
  const res = await fetch(imageUrl, { headers: { 'user-agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`No se pudo descargar el logo de Monarca (${res.status})`);
  const contentType = res.headers.get('content-type') || 'image/png';
  const ext = contentType.includes('webp') ? 'webp' : contentType.includes('jpeg') ? 'jpg' : 'png';
  const objectPath = `monarca-logo.${ext}`;
  const { error } = await sb.storage.from('logos').upload(objectPath, Buffer.from(await res.arrayBuffer()), {
    contentType,
    upsert: true,
  });
  if (error) throw error;
  return objectPath;
}

async function ensureCommerce(sellerId, logoPath) {
  const { data: existing, error: existingError } = await sb
    .from('comercio')
    .select('id')
    .eq('id_vendedor', sellerId)
    .order('fecha_creacion', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (existingError) throw existingError;

  const { data: existingLink } = existing
    ? await sb
        .from('comercio_direccion')
        .select('id_direccion')
        .eq('id_comercio', existing.id)
        .order('es_principal', { ascending: false })
        .order('orden', { ascending: true })
        .limit(1)
        .maybeSingle()
    : { data: null };

  const { data: ciudad, error: ciudadError } = await sb
    .from('ciudad')
    .select('id')
    .eq('nombre', 'Tandil')
    .limit(1)
    .single();
  if (ciudadError) throw ciudadError;

  const direccionDatos = {
    id_ciudad: ciudad.id,
    calle: COMERCIO.calle,
    nro: COMERCIO.nro,
    codigo_postal: COMERCIO.codigoPostal,
    localizacion: `SRID=4326;POINT(${COMERCIO.lon} ${COMERCIO.lat})`,
  };

  let direccionId = existingLink?.id_direccion ?? null;
  if (direccionId) {
    const { error } = await sb.from('direccion').update(direccionDatos).eq('id', direccionId);
    if (error) throw error;
  } else {
    const { data: nuevaDireccion, error } = await sb.from('direccion').insert(direccionDatos).select('id').single();
    if (error) throw error;
    direccionId = nuevaDireccion.id;
  }

  const comercioDatos = {
    nombre: COMERCIO.nombre,
    descripcion: COMERCIO.descripcion,
    logo_path: logoPath,
    online: false,
    web: COMERCIO.web,
  };

  let comercioId = existing?.id ?? null;
  if (comercioId) {
    const { error } = await sb.from('comercio').update(comercioDatos).eq('id', comercioId);
    if (error) throw error;
  } else {
    const { data: nuevo, error } = await sb
      .from('comercio')
      .insert({ id_vendedor: sellerId, ...comercioDatos })
      .select('id')
      .single();
    if (error) throw error;
    comercioId = nuevo.id;
  }

  if (!existingLink) {
    const { error: linkError } = await sb.from('comercio_direccion').insert({
      id_comercio: comercioId,
      id_direccion: direccionId,
      es_principal: true,
      orden: 0,
    });
    if (linkError) throw linkError;
  }

  const { error: contactosDeleteError } = await sb
    .from('comercio_contacto')
    .delete()
    .eq('id_comercio', comercioId);
  if (contactosDeleteError) throw contactosDeleteError;
  const { error: contactosInsertError } = await sb
    .from('comercio_contacto')
    .insert(CONTACTOS.map((c) => ({ id_comercio: comercioId, ...c })));
  if (contactosInsertError) throw contactosInsertError;

  const { error: horariosDeleteError } = await sb
    .from('comercio_horario')
    .delete()
    .eq('id_comercio', comercioId);
  if (horariosDeleteError) throw horariosDeleteError;
  const { error: horariosInsertError } = await sb
    .from('comercio_horario')
    .insert(HORARIOS.map((h) => ({ id_comercio: comercioId, ...h, apertura_2: null, cierre_2: null })));
  if (horariosInsertError) throw horariosInsertError;

  return comercioId;
}

async function deleteExistingPromos(comercioId) {
  const { data: promos, error } = await sb.from('promo').select('id').eq('id_comercio', comercioId);
  if (error) throw error;
  const ids = (promos ?? []).map((p) => p.id);
  for (const part of chunk(ids, 100)) {
    const { error: pubError } = await sb.from('promo_publicacion').delete().in('id_promo', part);
    if (pubError) throw pubError;
    const { error: imgError } = await sb.from('promo_imagen').delete().in('id_promo', part);
    if (imgError) throw imgError;
    const { error: filterError } = await sb.from('promo_filtro').delete().in('id_promo', part);
    if (filterError) throw filterError;
    const { error: promoError } = await sb.from('promo').delete().in('id', part);
    if (promoError) throw promoError;
  }
  const { error: bankError } = await sb.from('promo_bancaria').delete().eq('id_comercio', comercioId);
  if (bankError) throw bankError;
  return ids.length;
}

async function insertPromos(comercioId, rows) {
  const promos = rows.map((r) => ({
    ...r.promo,
    id_comercio: comercioId,
  }));
  const imagenes = rows.map((r) => r.imagen).filter((i) => i.path);
  const publicaciones = rows.map((r) => r.publicacion);

  for (const part of chunk(promos, 100)) {
    const { error } = await sb.from('promo').insert(part);
    if (error) throw error;
  }
  for (const part of chunk(imagenes, 200)) {
    const { error } = await sb.from('promo_imagen').insert(part);
    if (error) throw error;
  }
  for (const part of chunk(publicaciones, 100)) {
    const { error } = await sb.from('promo_publicacion').insert(part);
    if (error) throw error;
  }
}

async function insertBankPromos(comercioId, bankEntries) {
  const slugs = Object.values(BANK_PROMO_COPY).map((b) => b.slug);
  const { data: bancos, error } = await sb.from('banco').select('id,slug').in('slug', slugs);
  if (error) throw error;
  const idBySlug = new Map((bancos ?? []).map((b) => [b.slug, b.id]));

  const rows = [];
  const now = Date.now();
  for (let i = 0; i < bankEntries.length; i++) {
    const entry = bankEntries[i];
    const bankName = String(entry.bank ?? '').trim();
    const copy = BANK_PROMO_COPY[bankName];
    if (!copy) {
      console.warn(`Banco sin copy cargado (se saltea): ${bankName}`);
      continue;
    }
    const idBanco = idBySlug.get(copy.slug);
    if (!idBanco) throw new Error(`Falta el banco ${copy.slug} en la tabla banco`);
    rows.push({
      id_comercio: comercioId,
      id_banco: idBanco,
      titulo: copy.titulo,
      condiciones: `${copy.condiciones}\nBases y condiciones: ${BANCOS_BASES_URL}`,
      created_at: new Date(now + i * 1000).toISOString(),
      updated_at: new Date(now + i * 1000).toISOString(),
    });
  }
  if (rows.length) {
    const { error: insertError } = await sb.from('promo_bancaria').insert(rows);
    if (insertError) throw insertError;
  }
  return rows.length;
}

async function main() {
  console.log('Scrapeando promociones de productos de Monarca…');
  const [products, bankEntries, categoriesStruct] = await Promise.all([
    scrapeProducts(),
    scrapeBankDiscounts(),
    scrapeCategoryTree(),
  ]);
  console.log(
    `Encontradas ${products.length} promociones de productos y ${bankEntries.length} promos bancarias en la web.`,
  );

  const { data: categorias, error: categoriasError } = await sb.from('categoria').select('id,nombre');
  if (categoriasError) throw categoriasError;
  const appCategoryIdByName = new Map((categorias ?? []).map((c) => [c.nombre, c.id]));
  const topCategoryOf = makeTopCategoryResolver(categoriesStruct);
  const promoRows = buildPromoRows(products, topCategoryOf, appCategoryIdByName);
  console.log(`Armadas ${promoRows.length} publicaciones de promos para importar.`);

  const byAppCategory = {};
  const bySiteCategory = {};
  for (const row of promoRows) {
    byAppCategory[row.appCategoryName] = (byAppCategory[row.appCategoryName] ?? 0) + 1;
    bySiteCategory[row.siteCategory] = (bySiteCategory[row.siteCategory] ?? 0) + 1;
  }
  console.log('Promos por categoría de PromosApp:', byAppCategory);
  console.log('Promos por categoría raíz de Monarca:', bySiteCategory);

  const sellerId = await ensureSeller();
  const logoPath = await uploadLogo(bankEntries);
  const comercioId = await ensureCommerce(sellerId, logoPath);
  console.log(`Comercio Monarca listo: ${comercioId}`);

  const deleted = await deleteExistingPromos(comercioId);
  console.log(`Promos previas eliminadas: ${deleted}`);

  await insertPromos(comercioId, promoRows);
  const bankCount = await insertBankPromos(comercioId, bankEntries);
  console.log(`Importadas ${promoRows.length} promos de productos y ${bankCount} promos bancarias.`);

  const { data: visibles, error: visiblesError } = await sb.rpc('promosapp_card_base', {
    p_ciudad: 'Tandil',
  });
  if (visiblesError) throw visiblesError;
  const { count: propiasVisibles } = await sb
    .from('promo')
    .select('id', { count: 'exact', head: true })
    .eq('id_comercio', comercioId)
    .in('estado', ['PUBLISHED', 'ACTIVE']);
  console.log(`Promos de Monarca visibles/activas: ${propiasVisibles ?? promoRows.length}`);
  console.log(`Promos visibles ahora en Tandil: ${visibles?.length ?? 0}`);
  console.log(`Perfil público: /comercio/${comercioId}`);
  console.log(`Vendedor: ${SELLER_EMAIL}`);
}

main().catch((err) => {
  console.error(err?.message ?? err);
  process.exit(1);
});
