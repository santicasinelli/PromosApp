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
  const [a, b, s, p, m, f] = Array.from({ length: 6 }, () => randomUUID());
  const query = async (sql, params = [], client = c) => (await client.query(sql, params)).rows[0]?.v;
  await c.query(`insert into auth.users values ('${a}'),('${b}'),('${s}');
insert into comercio values('${m}','${s}','Prueba');
insert into promo(id,id_comercio,estado,campania,aprobada) values('${p}','${m}','ACTIVE','{"productos":[{"nombre":"Atún"}],"pro":true,"periodo":"month","tipo":"porcentaje","valor":20,"minimo":100,"acumulado":12000,"cupo":2,"sucursales":[]}',true);
insert into promo_publicacion values('${p}','ACTIVE',array[(now() at time zone 'America/Argentina/Buenos_Aires')::date],now()-interval '1 day',now()+interval '1 day');
insert into ah_factura(id,usuario,monto,proveedor) values('${f}','${a}',5000,'web');`);
  const rpc = (user, op, key, amount = null, expected = null, client = c) =>
    query(
      'select ah_canje($1,$2,$3,$4,$5,$6,$7) v',
      [user, op, p, key, op === 'emitir' ? key + 'pin' : null, amount, expected],
      client,
    );
  await assert.rejects(rpc(a, 'emitir', 'abc'), /activo/);
  assert.equal(await query("select count(*) v from buscar_promos(null,'atún')"), '1');
  assert.equal(await query("select count(*) v from buscar_promos(null,'otra cosa')"), '0');
  const pay = (n) => query("select ah_pago($1,'test',$2,'pagada','web') v", [f, n]);
  assert.equal(await pay(1), false);
  assert.equal(await pay(5000), true);
  assert.equal(await pay(5000), false);
  await rpc(a, 'emitir', 'abc');
  await assert.rejects(rpc(b, 'cotizar', 'abc', 20000), /autorizado/);
  await assert.rejects(rpc(s, 'cotizar', 'abc', 10), /mínimo/);
  await assert.rejects(rpc(s, 'confirmar', 'abc', 20000, 9999), /calcular/);
  assert.equal((await rpc(s, 'cotizar', 'abc', 20000)).saldo, 8000);
  const race = async (k, t, n, v) => {
    const x = await Promise.allSettled([rpc(s, 'confirmar', k, n, v), rpc(s, 'confirmar', t, n, v, d)]);
    assert.equal(x.filter((y) => y.status === 'fulfilled').length, 1, JSON.stringify(x));
  };
  await race('abc', 'abc', 20000, 4000);
  await assert.rejects(rpc(s, 'confirmar', 'abc', 20000, 4000));
  await rpc(a, 'emitir', 'def');
  assert.equal((await rpc(s, 'cotizar', 'def', 100000)).ahorro, 8000);
  await c.query("update ah_miembro set hasta=now()-interval '1 second'");
  await assert.rejects(rpc(s, 'confirmar', 'def', 100000, 8000), /activo/);
  await c.query(
    `update ah_miembro set hasta=now()+interval '1 day';insert into ah_miembro(usuario,hasta) values('${b}',now()+interval '1 day');`,
  );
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
  await c.query("update promo set nombre='Cambio'");
  assert.equal(await query('select aprobada v from promo'), false);
  assert.equal(await query("select count(*) v from buscar_promos(null,'atún')"), '0');
  await c.query('set role authenticated');
  await assert.rejects(rpc(b, 'emitir', 'x'), /permission|permiso/i);
  await assert.rejects(c.query('select * from ah_movimiento'), /permission|permiso/i);
  console.log('OK PostgreSQL: facturación, vigencia, comercio, topes, duplicados, concurrencia y permisos');
} finally {
  await c.end();
  await d.end();
  await pg.stop();
}
