// Ejecutar cada hora en un runner privado. Solo se consultan feeds expresamente autorizados por el operador.
import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import { diaAR, ars } from '../src/lib/ahorro.ts';
const env = process.env;
const db = createClient(env.PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
const now = new Date(),
  hoy = diaAR(now),
  tomorrow = diaAR(new Date(+now + 86400000));
const hora = Number(
  new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(now),
);
async function query(q) {
  const { data, error } = await q;
  if (error) throw error;
  return data;
}
const feeds = JSON.parse(env.PROMOS_FEEDS || '{}');
async function huella(url) {
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!res.ok || !url.startsWith('https://')) throw Error('Fuente no disponible');
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of res.body) {
    bytes += chunk.length;
    if (bytes > 2000000) throw Error('Fuente demasiado grande');
    hash.update(chunk);
  }
  return hash.digest('hex');
}
const bancos = [];
for (const b of await query(db.from('ah_banco').select('*').neq('estado', 'vencido'))) {
  const { fuente, fin } = b.datos;
  let estado = b.estado,
    h = b.huella;
  if (fin < hoy) estado = 'vencido';
  else if (Object.hasOwn(feeds, fuente)) {
    try {
      h = await huella(feeds[fuente]);
      if (h !== b.huella) estado = 'pendiente';
    } catch {
      estado = 'pendiente';
    }
  } else if (+now - Date.parse(b.revision) > 7 * 86400000) estado = 'pendiente';
  if (estado !== b.estado || h !== b.huella)
    await query(db.from('ah_banco').update({ estado, huella: h }).eq('id', b.id).eq('revision', b.revision));
  if (estado === 'vigente') bancos.push(b.datos);
}
await query(db.from('ah_codigo').delete().lt('vence', now.toISOString()));
await query(
  db
    .from('ah_intento')
    .delete()
    .lt('ventana', new Date(+now - 3600000).toISOString()),
);
const keys = (s) =>
  (s || '')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
const cats = await query(db.from('categoria').select('id,nombre'));
const recent = new Date(+now - 86400000).toISOString();
for (const { usuario, ajustes: a, token } of await query(
  db.from('ah_perfil').select('*').eq('ajustes->>hora', String(hora)),
)) {
  if (!a.tipos?.length || a.frecuencia === 'nunca') continue;
  const last = await query(
    db.from('ah_aviso').select('fecha').eq('usuario', usuario).order('fecha', { ascending: false }).limit(1),
  );
  if (last.length && +now - Date.parse(last[0].fecha) < (a.frecuencia === 'semanal' ? 167 : 23) * 3600000)
    continue;
  const avisos = [];
  if (a.tipos.includes('resumen') && hoy.endsWith('-01')) {
    const mes = diaAR(new Date(+now - 86400000)).slice(0, 7);
    const rows = await query(
      db
        .from('ah_movimiento')
        .select('ahorro')
        .eq('usuario', usuario)
        .gte('fecha', mes + '-01T00:00:00-03:00')
        .lt('fecha', hoy + 'T00:00:00-03:00'),
    );
    if (rows.length) avisos.push('El mes pasado ahorraste ' + ars(rows.reduce((s, x) => s + x.ahorro, 0)));
  }
  if (a.tipos.includes('bancos')) {
    const b = bancos.find(
      (b) =>
        a.medios.includes(b.medio) &&
        b.inicio <= tomorrow &&
        b.fin >= tomorrow &&
        b.dias.includes(new Date(tomorrow + 'T12:00Z').getUTCDay() || 7),
    );
    if (b) avisos.push('Mañana tenés un beneficio con ' + b.medio);
  }
  if (a.ciudad) {
    const seg = await query(db.from('ah_seguir').select('comercio').eq('usuario', usuario));
    const fav = await query(db.from('favorito').select('id_promo').eq('id_usuario', usuario));
    const cards = await query(
      db.rpc('promosapp_card_base', { p_ciudad: a.ciudad, p_lat: a.lat ?? null, p_lon: a.lon ?? null }),
    );
    for (const p of cards) {
      if (
        a.tipos.includes('vencen') &&
        fav.some((x) => x.id_promo === p.id) &&
        Date.parse(p.vence) - now < 86400000
      )
        avisos.push('Está por vencer ' + p.title);
      if (Date.parse(p.created_at) < Date.parse(recent)) continue;
      if (
        keys(a.categorias).length &&
        !keys(a.categorias).includes(cats.find((c) => c.id === p.id_categoria)?.nombre.toLowerCase())
      )
        continue;
      const match =
        (a.tipos.includes('favoritos') && seg.some((x) => x.comercio === p.seller.id)) ||
        (a.tipos.includes('productos') && keys(a.productos).some((x) => p.searchable.includes(x))) ||
        (a.tipos.includes('pro') && p.seller.campania?.canjeable) ||
        (a.tipos.includes('cercanas') && p.distance_m != null && p.distance_m <= a.radio * 1000);
      if (match) avisos.push(p.seller.business_name + ' publicó ' + p.title);
    }
  }
  if (!avisos.length) continue;
  const aviso = await query(
    db
      .from('ah_aviso')
      .upsert(
        { usuario, clave: hoy, mensaje: avisos.slice(0, 3).join(' · ') },
        { onConflict: 'usuario,clave', ignoreDuplicates: true },
      )
      .select('id')
      .maybeSingle(),
  );
  if (aviso && token && env.EXPO_ACCESS_TOKEN) {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.EXPO_ACCESS_TOKEN },
      body: JSON.stringify({
        to: token,
        title: 'Promos',
        body: 'Tenés novedades en Mi ahorro',
        channelId: 'promos',
      }),
    });
    if (res.ok && (await res.json()).data?.status === 'ok')
      await query(db.from('ah_aviso').update({ enviado: true }).eq('id', aviso.id));
  }
}
