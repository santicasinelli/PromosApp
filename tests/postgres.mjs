import { testAPI } from './api.mjs';
import EmbeddedPostgres from 'embedded-postgres';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const pg = new EmbeddedPostgres({
  databaseDir: mkdtempSync(join(tmpdir(), 'promos-test-')),
  user: 'postgres',
  password: randomUUID(),
  port: 55281,
  persistent: false,
  onLog: () => {},
});
await pg.initialise();
await pg.start();
const c = pg.getPgClient(),
  d = pg.getPgClient();
try {
  await c.connect();
  await d.connect();
  await c.query(`
create role anon; create role authenticated; create role service_role bypassrls;
create table orden(id uuid);create table orden_item(id uuid);
create schema auth; create function auth.uid() returns uuid language sql as 'select null::uuid'; create table auth.users(id uuid primary key);
create table categoria(id uuid primary key,nombre text);
create table ciudad(id uuid primary key,nombre text);
create table comercio(id uuid primary key,id_vendedor uuid,nombre text);
create table promo(id uuid primary key,id_comercio uuid,estado text,nombre text,descripcion text,precio numeric,precio_anterior numeric,id_categoria uuid,dias_modo text,dias_semana int[],dias_fechas date[],oferta_personalizada text,id_oferta uuid,canal text,exclusiva boolean);
create table promo_publicacion(id_promo uuid,estado text,fechas date[],inicio timestamptz,fin timestamptz);
`);
  const sql = readFileSync('supabase/migrations/20261218212737_plataforma_ahorro.sql', 'utf8');
  // Contratos mínimos para compilar también las lecturas. Los stubs no comprueban distancias PostGIS.
  await c.query(`
create domain geography as text; create domain geometry as text;
create domain promo_estado as text; create domain publicacion_estado as text;
create function st_makepoint(float8,float8) returns point language sql as 'select point($1,$2)';
create function st_setsrid(point,int) returns point language sql as 'select $1';
create function st_x(text) returns float8 language sql as 'select 0';
create function st_y(text) returns float8 language sql as 'select 0';
create function st_distance(text,text) returns float8 language sql as 'select 0';
create table direccion(id uuid primary key,calle text,nro text,id_ciudad uuid,localizacion geography);
alter table comercio add column online boolean,add column id_direccion uuid,add column logo_path text;
alter table promo add column created_at timestamptz default now();
alter table promo_publicacion add column id uuid default gen_random_uuid(),add column destacar boolean,add column publicar_instagram boolean,add column created_at timestamptz default now();
create table promo_imagen(id_promo uuid,path text,orden int,created_at timestamptz);
create table oferta(id uuid,nombre text);
create table promo_filtro(id_promo uuid,id_filtro uuid);
create table filtros(id uuid,slug text,orden int,activo boolean);
create function promosapp_normalize(text) returns text language sql as 'select lower($1)';
create function promosapp_promo_cumple_filtro(text[],text,float8,timestamptz,timestamptz,int) returns boolean language sql as 'select true';
`);
  await c.query(
    readFileSync('supabase/migrations/20261015300000_promo_filtro_hoy.sql', 'utf8').split(
      'create or replace function public.buscar_promos',
    )[0],
  );
  await c.query(sql);
  await c.query(
    'create table usuario(id uuid primary key,tipo text);create table favorito(id_promo uuid,id_usuario uuid);alter table promo_publicacion add column destacar_fechas date[],add column instagram_fechas date[], add column precio_base numeric, add column precio_adicionales numeric, add column precio_total numeric;',
  );
  await c.query(readFileSync('supabase/migrations/20261222120000_canjes_tandil.sql', 'utf8'));
  await c.query(readFileSync('supabase/migrations/20261222235000_descubrir.sql', 'utf8'));
  const [a, b, s, p, m, f] = Array.from({ length: 6 }, () => randomUUID());
  const query = async (sql, params = [], client = c) => (await client.query(sql, params)).rows[0]?.v;
  await c.query(`insert into auth.users values ('${a}'),('${b}'),('${s}');
insert into comercio values('${m}','${s}','Prueba');
insert into promo(id,id_comercio,estado,campania,aprobada) values('${p}','${m}','ACTIVE','{"productos":[{"nombre":"Atún"}],"canjeable":true,"periodo":"month","tipo":"porcentaje","valor":20,"minimo":100,"acumulado":12000,"cupo":2,"sucursales":[]}',true);
insert into promo_publicacion values('${p}','ACTIVE',array[(now() at time zone 'America/Argentina/Buenos_Aires')::date],now()-interval '1 day',now()+interval '1 day');
insert into ah_factura(id,usuario,monto,proveedor) values('${f}','${a}',5000,'web');`);
  const rpc = (user, op, key, amount = null, expected = null, client = c) =>
    query(
      'select ah_canje($1,$2,$3,$4,$5,$6,$7,null,1,300) v',
      [user, op, p, key, op === 'emitir' ? key + 'pin' : null, amount, expected],
      client,
    );

  assert.equal(await query("select count(*) v from buscar_promos(null,'atún')"), '1');
  assert.equal(await query("select count(*) v from buscar_promos(null,'otra cosa')"), '0');
  await rpc(a, 'emitir', 'abc');
  assert.equal(
    await query(
      "select vence-clock_timestamp() between interval '115 seconds' and interval '120 seconds' v from ah_codigo",
    ),
    true,
  );
  await assert.rejects(rpc(b, 'cotizar', 'abc', 20000), /autorizad/);
  await assert.rejects(rpc(s, 'cotizar', 'abc', 10), /mínimo/);
  await assert.rejects(rpc(s, 'confirmar', 'abc', 20000, 9999), /calcular/);
  assert.equal((await rpc(s, 'cotizar', 'abc', 20000)).saldo, 8000);
  assert.equal(await query('select count(*) v from ah_comision'), '0');
  assert.equal(await query('select count(*) v from ah_movimiento'), '0');
  const race = async (k, t, n, v) => {
    const x = await Promise.allSettled([rpc(s, 'confirmar', k, n, v), rpc(s, 'confirmar', t, n, v, d)]);
    assert.equal(x.filter((y) => y.status === 'fulfilled').length, 1, JSON.stringify(x));
  };
  await race('abc', 'abc', 20000, 4000);
  await assert.rejects(rpc(s, 'confirmar', 'abc', 20000, 4000));
  await rpc(a, 'emitir', 'def');
  assert.equal((await rpc(s, 'cotizar', 'def', 100000)).ahorro, 8000);
  await rpc(b, 'emitir', 'ghi');
  await race('def', 'ghi', 20000, 4000);
  assert.equal(await query('select count(*) v from ah_movimiento'), '2');
  await c.query(
    'update promo set campania=campania||\'{"cupo":0,"tope":1500}\'::jsonb;update promo set aprobada=true',
  );
  await rpc(a, 'emitir', 'otro');
  assert.equal((await query("select ah_canje($1,'cotizar',null,null,'otropin',20000) v", [s])).ahorro, 1500);
  await c.query("update ah_codigo set vence=now()-interval '1 second'");
  await assert.rejects(rpc(s, 'confirmar', 'otro', 20000, 1500), /vencido/);
  await c.query(
    'update promo set campania=campania||\'{"tipo":"cantidad","lleva":2,"paga":1,"tope":0}\'::jsonb;update promo set aprobada=true',
  );
  await rpc(a, 'emitir', 'dos');
  assert.equal(
    (await query("select ah_canje($1,'cotizar',null,'dos',null,6000,null,null,3) v", [s])).ahorro,
    2000,
  );
  await testAPI(c, a, s, b, p);
  // Aislar las métricas del siguiente escenario de la visita de prueba en Edge.
  await c.query('delete from ah_evento where promo=$1 and descubrir', [p]);
  await c.query("update promo set nombre='Cambio'");
  assert.equal(await query('select aprobada v from promo'), false);
  assert.equal(await query("select count(*) v from buscar_promos(null,'atún')"), '0');
  const inicial = process.env.TEST_CAJA === '1' ? 4 : 3;
  assert.equal(Number(await query('select count(*) v from ah_comision')), inicial);
  const [ciudad, local, otro, cat, admin] = Array.from({ length: 5 }, () => randomUUID());
  await c.query('insert into auth.users values($1)', [admin]);
  await c.query("insert into ah_rol values($1,'admin')", [admin]);
  await c.query("insert into ciudad values($1,'Tandil')", [ciudad]);
  await c.query('insert into direccion(id,id_ciudad) values($1,$1)', [ciudad]);
  await c.query('update comercio set online=false,id_direccion=$1', [ciudad]);
  await c.query("insert into categoria values($1,'Café')", [cat]);
  await c.query("insert into ah_sucursal values($1,$3,$4,'Centro',0,0,true),($2,$3,$4,'Norte',0,0,true)", [
    local,
    otro,
    m,
    ciudad,
  ]);
  const operar = (user, task, id, data) => query('select ah_operar($1,$2,$3,$4) v', [user, task, id, data]);
  await assert.rejects(operar(a, 'alta', local, { usuario: b }), /autorizada/);
  await operar(s, 'alta', local, { usuario: b });
  const hoy = await query('select promosapp_hoy()::text v');
  const reglas = {
    fuente: 'https://example.org/',
    condiciones: 'Solo mostrador',
    inicio: hoy,
    fin: hoy,
    canjeable: false,
    periodo: 'month',
    sucursales: [],
    tipo: 'porcentaje',
    valor: 20,
  };
  const editorial = (user, r) =>
    query("select ah_editorial($1,$2,$3,'Café','Oferta',$4,null) v", [user, m, cat, r]);
  await assert.rejects(editorial(a, reglas), /administración/);
  await assert.rejects(editorial(admin, { ...reglas, fuente: '' }), /fuente/);
  const publica = await editorial(admin, reglas);
  assert.equal(await query('select precio_total v from promo_publicacion where id_promo=$1', [publica]), '0');
  await assert.rejects(query("select ah_canje($1,'emitir',$2,'pub','pin') v", [a, publica]), /habilitado/);
  await c.query("insert into ah_evento(usuario,promo,tipo) values($1,$2,'interes')", [a, publica]);
  await assert.rejects(
    c.query("insert into ah_evento(usuario,promo,tipo) values($1,$2,'interes')", [a, publica]),
  );
  assert.equal(await query('select interesados v from ah_reporte where id=$1', [publica]), '1');
  const exclusiva = await editorial(admin, {
    ...reglas,
    canjeable: true,
    origen: publica,
    tipo: 'cantidad',
    lleva: 2,
    paga: 1,
    sucursales: [local, otro],
  });
  const emitir = (key) => query("select ah_canje($1,'emitir',$2,$3,$4) v", [a, exclusiva, key, key + 'pin']);
  const venta = (suc, fee = 300, key = 'actual', actor = b) =>
    query("select ah_canje($1,'confirmar',null,$2,null,4000,2000,$3,2,$4) v", [actor, key, suc, fee]);
  await emitir('viejo');
  const visita = randomUUID();
  const senal = (tipo, ms = 1000) =>
    query('select ah_senal($1,$2,$3,$4,$5) v', [a, exclusiva, tipo, visita, ms]);
  await senal('vista');
  await senal('vista');
  await senal('duracion', 8300);
  await senal('gusta');
  await senal('gusta');
  await senal('compartir');
  await senal('ruta');
  await senal('comercio');
  const feed = (cursor = null, modo = 'vos', focus = null) =>
    query("select ah_descubrir($1,'Tandil',$2,null,null,$3,$4,2) v", [a, modo, focus, cursor]);
  assert.equal((await feed(null, 'cerca')).items.length, 0);
  const visible = await feed(null, 'vos', exclusiva);
  assert.ok(visible.items[0].gustada);
  assert.equal(visible.items[0].id, exclusiva);
  assert.equal(visible.items[0].sucursal?.length > 0, true);
  assert.equal(await query('select count(*) v from favorito'), '0');
  await c.query('insert into favorito values($1,$2,true)', [exclusiva, a]);
  const prev = await query('select count(*) v from ah_comision');
  await query("select ah_emitir_descubrir($1,$2,'actual','actualpin') v", [a, exclusiva]);
  assert.equal(await query('select count(*) v from ah_comision'), prev);
  await assert.rejects(venta(local, 300, 'viejo'), /inválido/);
  await assert.rejects(venta(otro), /autorizada/);
  await assert.rejects(venta(null), /autorizada/);
  await assert.rejects(venta(local, 300, 'actual', a), /autorizado/);
  await operar(s, 'baja', local, { usuario: b });
  await assert.rejects(venta(local), /autorizada/);
  await operar(s, 'alta', local, { usuario: b });
  await assert.rejects(operar(s, 'tarifa', null, { monto: 999 }), /administración/);
  await operar(admin, 'tarifa', null, { monto: 450 });
  await assert.rejects(venta(local), /calcular/);
  await c.query('update ah_sucursal set activa=false where id=$1', [local]);
  await assert.rejects(venta(local, 450), /adherida/);
  await c.query('update ah_sucursal set activa=true where id=$1', [local]);
  const ticket = await venta(local, 450);
  assert.equal(ticket.ahorro, 2000);
  assert.equal(await query('select pendiente v from ah_saldos'), (inicial * 300 + 450).toFixed(2));
  const recibo = { monto: 450, referencia: 'recibo local' };
  await assert.rejects(operar(s, 'liquidar', ticket.recibo, recibo), /administración/);
  await operar(admin, 'liquidar', ticket.recibo, recibo);
  await assert.rejects(operar(admin, 'liquidar', ticket.recibo, recibo), /cobrada/);
  assert.equal(await query('select pendiente v from ah_saldos'), (inicial * 300).toFixed(2));
  assert.equal(await query('select cobrado v from ah_saldos'), '450.00');
  assert.equal(await query("select count(*) v from ah_audit where accion='canje'"), String(inicial + 1));
  const stats = await query('select ah_metricas($1) v', [m]);
  assert.equal(stats.total.Interesados, 1);
  for (const k of [
    'Vistas',
    'Cuentas únicas',
    'Me gusta',
    'Guardados',
    'Compartidas',
    'Cómo llegar',
    'Visitas al comercio',
    'Cupones generados',
    'Canjes',
  ])
    assert.equal(stats.descubrir[k], 1, k);
  assert.equal(stats.descubrir['Segundos por vista'], 8.3);
  assert.equal(stats.descubrir.Comisiones, 450);
  assert.equal(stats.descubrir['Conversión'], '100.00%');
  await senal('quitar');
  assert.equal(await query('select count(*) v from favorito'), '1');
  assert.equal((await feed(null, 'hoy', exclusiva)).items[0].gustada, false);
  assert.equal(stats.total.Canjes, inicial + 1);
  assert.equal(stats.promos.find((x) => x.id === exclusiva).metricas['Consumo neto'], 2000);
  assert.equal(await query('select cobrado v from ah_saldo_global'), '450.00');
  await c.query("insert into usuario values($1,'C')", [a]);
  const ficha = (user, id, datos) => query('select ah_ficha($1,$2,$3) v', [user, id, datos]);
  const fichaDatos = { nombre: 'Tandil', calle: 'Prueba', nro: '100', lat: -37.32, lon: -59.14 };
  await assert.rejects(ficha(b, null, fichaDatos), /administración/);
  const comercioNuevo = await ficha(admin, null, fichaDatos);
  const conFicha = (r) =>
    query("select ah_editorial($1,$2,$3,'Prueba','Oferta',$4,null) v", [admin, comercioNuevo, cat, r]);
  const fuente = await conFicha(reglas);
  const acuerdo = { ...reglas, origen: fuente, canjeable: true, tipo: 'cantidad', lleva: 2, paga: 1 };
  await assert.rejects(conFicha(acuerdo), /titular/);
  await ficha(admin, comercioNuevo, { usuario: a });
  await assert.rejects(ficha(admin, comercioNuevo, { usuario: a }));
  assert.ok(await conFicha(acuerdo));
  const draft = randomUUID();
  const revision = await query(
    "insert into promo(id,id_comercio,id_categoria,nombre,estado) values($1,$2,$3,'Gratis','DRAFT') returning revision v",
    [draft, m, cat],
  );
  const programar = (user) =>
    query('select ah_publicar($1,$2,$3) v', [
      user,
      m,
      JSON.stringify([{ id: draft, revision, fechas: [hoy] }]),
    ]);
  await assert.rejects(programar(b), /autorizado/);
  await programar(s);
  await assert.rejects(programar(s));
  assert.equal(await query('select precio_total v from promo_publicacion where id_promo=$1', [draft]), '0');
  const page1 = await feed();
  assert.ok(page1.cursor);
  const page2 = await feed(page1.cursor);
  assert.ok(page2.items.length && !page2.items.some((x) => page1.items.find((y) => x.id === y.id)));
  await c.query('set role authenticated');
  await assert.rejects(feed(), /permission|permiso/i);
  await assert.rejects(senal('gusta'), /permission|permiso/i);
  for (const table of ['ah_gusto', 'ah_comision', 'ah_reporte', 'ah_empleado', 'ah_saldos', 'ah_codigo'])
    await assert.rejects(c.query('select * from ' + table), /permission|permiso/i);
  await assert.rejects(operar(admin, 'tarifa', null, { monto: 1 }), /permission|permiso/i);
  await assert.rejects(rpc(b, 'emitir', 'x'), /permission|permiso/i);
  await assert.rejects(c.query('select * from ah_movimiento'), /permission|permiso/i);
  console.log('OK PostgreSQL: facturación, vigencia, comercio, topes, duplicados, concurrencia y permisos');
} finally {
  await c.end();
  await d.end();
  await pg.stop();
}
