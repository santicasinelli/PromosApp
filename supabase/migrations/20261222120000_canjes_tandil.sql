-- Conservar los movimientos y contratos históricos. Sin trial ni acreditación Pro.
drop trigger if exists trg_comercio_pro_trial on public.comercio;
revoke execute on function public.ah_pago from service_role;
alter table public.ah_config add column comision numeric(12,2) not null default 300 check(comision>=0);
alter table public.ah_movimiento add column operador uuid;
alter table public.ah_evento drop constraint ah_evento_tipo_check,
 add check(tipo in ('vista','ruta','compartir','interes')),
 add check(tipo!='interes' or usuario is not null);
create unique index interes_cuenta on public.ah_evento(promo,usuario) where tipo='interes';
create table public.ah_empleado(
 id uuid primary key default gen_random_uuid(),
 sucursal uuid not null references public.ah_sucursal on delete cascade,
 usuario uuid not null references auth.users on delete cascade,
 unique(sucursal,usuario));
create index empleado_usuario on public.ah_empleado(usuario);
create table public.ah_comision(
 id uuid primary key references public.ah_movimiento,
 comercio uuid not null, monto numeric(12,2) not null check(monto>=0),
 fecha timestamptz not null default clock_timestamp(),
 cobrada timestamptz, referencia text, administrador uuid,
 check((cobrada is null and referencia is null and administrador is null) or
       (cobrada is not null and referencia is not null and administrador is not null)));
create index comision_comercio on public.ah_comision(comercio,cobrada);
alter table public.ah_empleado enable row level security;
alter table public.ah_comision enable row level security;
revoke all on public.ah_empleado,public.ah_comision from public,anon,authenticated,service_role;
grant select,insert,delete on public.ah_empleado to service_role;
grant select,insert on public.ah_comision to service_role;
grant update(cobrada,referencia,administrador) on public.ah_comision to service_role;
update public.promo set bloqueada=true where campania->>'pro'='true';

create function public.ah_operar(actor uuid, tarea text, objeto uuid, datos jsonb)
 returns void language plpgsql set search_path=public,pg_temp as $$
declare u uuid;
begin
 if tarea in ('alta','baja') then
   u:=(datos->>'usuario')::uuid;
   perform 1 from comercio c join ah_sucursal s on c.id=s.comercio
    where c.id_vendedor=actor and s.id=objeto and (s.activa or tarea='baja') for share;
   if not found or actor=u then raise exception 'Sucursal no autorizada'; end if;
   if tarea='alta' then
     insert into ah_empleado(sucursal,usuario) values(objeto,u);
   else
     delete from ah_empleado where sucursal=objeto and usuario=u;
     if not found then raise exception 'Asignación inexistente'; end if;
   end if;
 else
   perform 1 from ah_rol where usuario=actor and rol='admin' for share;
   if not found then raise exception 'Se requiere administración'; end if;
   if tarea='tarifa' then
     update ah_config set comision=(datos->>'monto')::numeric where id=1;
   elsif tarea='liquidar' then
     if coalesce(length(trim(datos->>'referencia')),0)=0 then raise exception 'Falta referencia'; end if;
     update ah_comision set cobrada=clock_timestamp(),administrador=actor,referencia=datos->>'referencia'
      where id=objeto and cobrada is null and monto=(datos->>'monto')::numeric;
     if not found then raise exception 'Importe incorrecto o comisión ya cobrada'; end if;
   else raise exception 'Operación desconocida'; end if;
 end if;
 insert into ah_audit(actor,accion,objeto) values(actor,tarea,(datos||jsonb_build_object('id',objeto))::text);
end $$;

-- Se bloquea primero la promoción, incluso si hay varios clientes y varias cajas.
drop function public.ah_canje;
create function public.ah_canje(actor uuid, operacion text, oferta uuid default null, secreto text default null, corto text default null,
 importe numeric default null, esperado numeric default null, suc uuid default null, unidades integer default 1, tarifa_esperada numeric default null)
 returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare
 p promo; c ah_codigo; r jsonb; cliente uuid:=actor; dia date; desde timestamptz;
 usos bigint; globales bigint; acumulado numeric; restante numeric; descuento numeric; info jsonb; recibo uuid; tienda comercio; tarifa numeric;
begin
 if operacion in ('cotizar','confirmar') then
   select * into c from ah_codigo where hash=secreto or pin=corto;
   if not found then raise exception 'Código inválido'; end if;
   oferta:=c.promo; cliente:=c.usuario;
 elsif operacion not in ('emitir','consultar') or operacion is null then raise exception 'Operación inválida'; end if;
 select * into p from promo where id=oferta for update;
 r:=p.campania;
 if p.id is null or p.bloqueada or not p.aprobada or (r->>'canjeable') is distinct from 'true' or p.estado not in ('PUBLISHED','ACTIVE')
 then raise exception 'Beneficio no habilitado'; end if;
 select * into tienda from comercio where id=p.id_comercio for share;
 if tienda.id_vendedor is null then raise exception 'Comercio sin titular'; end if;
 if c.hash is not null then
   if cliente=actor then raise exception 'Comercio no autorizado'; end if;
   perform 1 from ah_codigo where hash=c.hash and revision=p.revision and vence>clock_timestamp() for update;
   if not found then raise exception 'Código vencido o utilizado'; end if;
 end if;
 if c.hash is not null and tienda.id_vendedor is distinct from actor then
   perform 1 from ah_empleado where usuario=actor and sucursal=suc for share;
   if not found then raise exception 'Sucursal no autorizada'; end if;
 end if;
 dia:=(clock_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date;
 perform 1 from promo_publicacion where id_promo=p.id and estado in ('ACTIVE','CONFIRMED') and dia=any(fechas)
 and inicio<=clock_timestamp() and fin>clock_timestamp() for share;
 if not found or dia<nullif(r->>'inicio','')::date or dia>nullif(r->>'fin','')::date or r->>'disponible'='false'
 or (p.dias_modo='semana' and not (extract(isodow from dia)::int=any(p.dias_semana)))
 or (p.dias_modo='fechas' and not (dia=any(p.dias_fechas))) then raise exception 'Fuera de vigencia'; end if;
 if jsonb_array_length(r->'sucursales')>0 then
   perform 1 from ah_sucursal where comercio=p.id_comercio and activa and (r->'sucursales') ? id::text and (c.hash is null or id=suc) for share;
   if not found then raise exception 'Sucursal no adherida'; end if;
 elsif suc is not null then raise exception 'Solo casa central'; end if;
 desde:=date_trunc(r->>'periodo',dia::timestamp) at time zone 'America/Argentina/Buenos_Aires';
 select count(*),count(*) filter(where usuario=cliente and fecha>=desde),coalesce(sum(ahorro) filter(where usuario=cliente and fecha>=desde),0)
 into globales,usos,acumulado from ah_movimiento where promo=p.id;
 restante:=nullif((r->>'acumulado')::numeric,0)-acumulado;
 if globales>=nullif((r->>'cupo')::int,0) or usos>=nullif((r->>'usos')::int,0) or restante<=0 then raise exception 'Tope agotado'; end if;
 info:=jsonb_build_object('restante',restante,'usos',usos,'cupo',nullif((r->>'cupo')::int,0)-globales,'nombre',p.nombre,'reglas',r);
 if operacion='consultar' then return info; end if;
 if operacion='emitir' then
   insert into ah_codigo values(secreto,corto,cliente,p.id,p.revision,clock_timestamp()+interval '2 minutes')
   on conflict(usuario,promo) do update set hash=excluded.hash,pin=excluded.pin,revision=excluded.revision,vence=excluded.vence returning vence into c.vence;
   return info||jsonb_build_object('vence',c.vence);
 end if;
 if importe is null or importe<=0 or importe>999999999 or importe<>round(importe,2) or importe<(r->>'minimo')::numeric then raise exception 'Revisá el mínimo y el importe'; end if;
 descuento:=case r->>'tipo'
 when 'porcentaje' then importe*(r->>'valor')::numeric/100
 when 'pesos' then (r->>'valor')::numeric
 when 'cantidad' then floor(unidades/(r->>'lleva')::numeric)*((r->>'lleva')::int-(r->>'paga')::int)*importe/unidades end;
 if descuento is null or descuento<=0 then raise exception 'Compra no elegible'; end if;
 descuento:=least(importe,round(descuento,2),restante,nullif((r->>'tope')::numeric,0));
 if descuento<=0 then raise exception 'Sin saldo'; end if;
 select comision into strict tarifa from ah_config where id=1 for share;
 if operacion='confirmar' then
   if tarifa is distinct from tarifa_esperada or descuento is distinct from esperado then raise exception 'Volvé a calcular el descuento'; end if;
   delete from ah_codigo where hash=c.hash and vence>clock_timestamp();
   if not found then raise exception 'Código vencido'; end if;
   insert into ah_movimiento(operador,usuario,comercio,local,categoria,promo,sucursal,compra,ahorro,comprobante)
    values(actor,cliente,tienda.id,tienda.nombre,coalesce((select nombre from categoria where id=p.id_categoria),'Otros'),p.id,suc,importe,descuento,c.hash)
    returning id into recibo;
   insert into ah_comision(id,comercio,monto) values(recibo,tienda.id,tarifa);
   insert into ah_audit(actor,accion,objeto) values(actor,'canje',jsonb_build_object('id',recibo,'comision',tarifa,'sucursal',suc)::text);
 end if;
 return info||jsonb_build_object('compra',importe,'ahorro',descuento,'total',importe-descuento,'saldo',restante-descuento,'recibo',recibo,'comision',tarifa);
end $$;


-- Un carrito se publica íntegro, sin adicionales, suscripción ni orden de pago.
create function public.ah_publicar(actor uuid, tienda uuid, items jsonb)
 returns void language plpgsql set search_path=public,pg_temp as $$
declare item jsonb; p promo; dias date[]; admin boolean; inicio_ar date; fin_ar date;
begin
 select exists(select 1 from ah_rol where usuario=actor and rol='admin') into admin;
 perform 1 from comercio where id=tienda and (id_vendedor=actor or admin) for update;
 if not found then raise exception 'Comercio no autorizado'; end if;
 if not admin and (select count(*) from promo where id_comercio=tienda and estado in ('ACTIVE','PUBLISHED'))
   + jsonb_array_length(items) > (select limite_inicial from ah_config where id=1)
 then raise exception 'Alcanzaste el límite de promociones activas'; end if;
 for item in select * from jsonb_array_elements(items) loop
   select * into p from promo where id=(item->>'id')::uuid and id_comercio=tienda for update;
   if not found or p.estado in ('ACTIVE','PUBLISHED') or p.bloqueada or p.id_categoria is null
     or p.revision is distinct from (item->>'revision')::uuid or p.campania->>'pro'='true'
     or (p.campania->>'canjeable'='true' and not p.aprobada)
   then raise exception 'Revisá la promoción y su aprobación'; end if;
   select array_agg(d::date order by d) into dias from jsonb_array_elements_text(item->'fechas') d;
   inicio_ar:=dias[1]; fin_ar:=dias[cardinality(dias)];
   if inicio_ar is null or fin_ar<public.promosapp_hoy() or inicio_ar<nullif(p.campania->>'inicio','')::date
    or fin_ar>nullif(p.campania->>'fin','')::date then raise exception 'Fechas fuera de vigencia'; end if;
   update promo set estado='PUBLISHED' where id=p.id;
   insert into promo_publicacion(id_promo,inicio,fin,fechas,destacar,publicar_instagram,
     destacar_fechas,instagram_fechas,precio_base,precio_adicionales,precio_total,estado)
   values(p.id,inicio_ar::timestamp at time zone 'America/Argentina/Buenos_Aires',
    (fin_ar+1)::timestamp at time zone 'America/Argentina/Buenos_Aires',dias,false,false,
    '{}','{}',0,0,0,'CONFIRMED');
   insert into ah_audit(actor,accion,objeto) values(actor,'publicar',p.id::text);
 end loop;
end $$;

-- La exclusiva es una publicación nueva vinculada a la que generó interés.
create function public.ah_editorial(actor uuid, tienda uuid, categoria_id uuid, titulo text, etiqueta text, reglas jsonb, imagen text)
 returns uuid language plpgsql set search_path=public,pg_temp as $$
declare p promo; dias date[]; primera date:=(reglas->>'inicio')::date; ultima date:=(reglas->>'fin')::date;
begin
 perform 1 from ah_rol where usuario=actor and rol='admin' for share;
 if not found then raise exception 'Se requiere administración'; end if;
 perform 1 from comercio c join direccion d on d.id=c.id_direccion join ciudad ci on ci.id=d.id_ciudad
   where c.id=tienda and lower(ci.nombre)='tandil' and not c.online for share;
 if not found then raise exception 'Elegí un comercio de Tandil'; end if;
 if primera is null or ultima is null or ultima<primera or ultima-primera>365
   or coalesce(reglas->>'fuente','') not like 'https://%' or coalesce(trim(reglas->>'condiciones'),'')=''
 then raise exception 'Revisá fuente, vigencia y condiciones'; end if;
 if reglas->>'canjeable'='true' then
   if not exists(select 1 from comercio where id=tienda and id_vendedor is not null) then raise exception 'Vinculá al titular antes de habilitar el canje'; end if;
   perform 1 from promo where id=(reglas->>'origen')::uuid and id_comercio=tienda
     and campania->>'canjeable' is distinct from 'true';
   if not found then raise exception 'Falta la oferta pública original'; end if;
 end if;
 if exists(select 1 from jsonb_array_elements_text(reglas->'sucursales') x
    where not exists(select 1 from ah_sucursal where comercio=tienda and activa and id=x::uuid))
 then raise exception 'Sucursal inválida'; end if;
 insert into promo(id,id_comercio,id_categoria,nombre,descripcion,oferta_personalizada,canal,estado,campania,exclusiva,aprobada)
 values(gen_random_uuid(),tienda,categoria_id,titulo,reglas->>'condiciones',etiqueta,'enlocal','DRAFT',reglas,
   (reglas->>'canjeable')::boolean,true) returning * into p;
 if imagen is not null then insert into promo_imagen(id_promo,path,orden) values(p.id,imagen,0); end if;
 select array_agg(primera+i order by i) into dias from generate_series(0,ultima-primera) i;
 perform ah_publicar(actor,tienda,jsonb_build_array(jsonb_build_object('id',p.id,'revision',p.revision,'fechas',dias)));
 return p.id;
end $$;
revoke all on function public.ah_editorial,public.ah_publicar,public.ah_operar from public,anon,authenticated;
grant execute on function public.ah_editorial,public.ah_publicar,public.ah_operar to service_role;

create view public.ah_reporte with (security_invoker=true) as
select p.id,p.nombre,p.id_comercio,p.id_categoria,c.nombre as comercio,p.campania->>'origen' as origen,
 coalesce(p.campania->>'canjeable'='true',false) as exclusiva,
 (select count(*) from favorito where id_promo=p.id) as guardados,
 (select count(*) from ah_evento where promo=p.id and tipo='vista') as vistas,
 (select count(*) from ah_evento where promo=p.id and tipo='interes') as interesados,
 (select count(*) from ah_movimiento where promo=p.id) as canjes,
 (select coalesce(sum(total),0) from ah_movimiento where promo=p.id) as consumo,
 (select coalesce(sum(ahorro),0) from ah_movimiento where promo=p.id) as ahorro
from public.promo p join public.comercio c on p.id_comercio=c.id;
create view public.ah_saldos with (security_invoker=true) as
select comercio,coalesce(sum(monto) filter(where cobrada is null),0) as pendiente,
 coalesce(sum(monto) filter(where cobrada is not null),0) as cobrado,count(*) as canjes
from public.ah_comision group by comercio;
revoke all on public.ah_saldos,public.ah_reporte from public,anon,authenticated;
grant select on public.ah_saldos,public.ah_reporte to service_role;

drop policy ah_visibilidad on public.promo;
create policy ah_visibilidad on public.promo as restrictive for select to anon,authenticated using (
 (not bloqueada and (aprobada or campania->>'canjeable' is distinct from 'true')
 and coalesce(campania->>'disponible','true')='true'
 and public.promosapp_hoy() between coalesce(nullif(campania->>'inicio','')::date,'-infinity') and coalesce(nullif(campania->>'fin','')::date,'infinity'))
 or exists(select 1 from public.comercio cm where cm.id=promo.id_comercio and cm.id_vendedor=(select auth.uid()))
);
create or replace function public.promosapp_card_base(
  p_ciudad text default null::text,
  p_lat double precision default null::double precision,
  p_lon double precision default null::double precision
)
returns table(id uuid, title text, image_url text, original_price numeric, promo_price numeric, is_gold boolean, seller jsonb, distance_m double precision, created_at timestamp with time zone, exclusiva boolean, destacada boolean, id_categoria uuid, searchable text, offer_label text, description text, filtros text[], vence timestamp with time zone, dias_validos jsonb)
language sql
stable
as $function$
  with user_point as (
    select case
      when p_lat is null or p_lon is null then null::geography
      else st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography
    end as geog
  )
  select distinct on (p.id)
    p.id,
    p.nombre as title,
    img.path as image_url,
    p.precio_anterior as original_price,
    p.precio as promo_price,
    (pp.destacar and pp.publicar_instagram) as is_gold,
    jsonb_build_object(
      'id', c.id,
      'business_name', c.nombre,
      'city', ci.nombre,
      'address', trim(coalesce(d.calle, '') || ' ' || coalesce(d.nro, '')),
      'logo_path', c.logo_path,
      'online', c.online, 'campania',p.campania
    ) as seller,
    case
      when up.geog is not null and d.localizacion is not null
        then st_distance(d.localizacion, up.geog)
      else null::double precision
    end as distance_m,
    greatest(p.created_at, pp.created_at) as created_at,
    p.exclusiva,
    pp.destacar as destacada,
    p.id_categoria,
    public.promosapp_normalize(
      concat_ws(' ', p.nombre, p.descripcion, c.nombre, cat.nombre, ofe.nombre, p.oferta_personalizada, (select string_agg(x->>'nombre',' ') from jsonb_array_elements(p.campania->'productos') x where x->>'disponible' is distinct from 'false'))
    ) as searchable,
    nullif(btrim(coalesce(p.oferta_personalizada, ofe.nombre, '')), '') as offer_label,
    nullif(btrim(coalesce(p.descripcion, '')), '') as description,
    coalesce(fl.filtros, '{}'::text[]) as filtros,
    pp.fin as vence,
    case
      when p.dias_modo = 'semana' then jsonb_build_object('modo', 'semana', 'dias', to_jsonb(p.dias_semana))
      when p.dias_modo = 'fechas' then jsonb_build_object('modo', 'fechas', 'fechas', to_jsonb(p.dias_fechas))
      else null
    end as dias_validos
  from public.promo p
  join public.comercio c on c.id = p.id_comercio
  join public.promo_publicacion pp on pp.id_promo = p.id
  left join public.direccion d on d.id = c.id_direccion
  left join public.ciudad ci on ci.id = d.id_ciudad
  left join public.categoria cat on cat.id = p.id_categoria
  left join public.oferta ofe on ofe.id = p.id_oferta
  left join lateral (
    select pi.path
    from public.promo_imagen pi
    where pi.id_promo = p.id
    order by pi.orden, pi.created_at
    limit 1
  ) img on true
  left join lateral (
    select array_agg(f.slug order by f.orden) as filtros
    from public.promo_filtro pf
    join public.filtros f on f.id = pf.id_filtro
    where pf.id_promo = p.id and f.activo
  ) fl on true
  cross join user_point up
  where p.estado in ('PUBLISHED'::public.promo_estado, 'ACTIVE'::public.promo_estado)
    and pp.estado in ('ACTIVE'::public.publicacion_estado, 'CONFIRMED'::public.publicacion_estado)
    and pp.inicio <= now()
    and pp.fin > now()
    and public.promosapp_hoy() = any(pp.fechas)
    and not p.bloqueada and (p.aprobada or p.campania->>'canjeable' is distinct from 'true')
    and coalesce(p.campania->>'disponible','true')='true'
    and public.promosapp_hoy() between coalesce(nullif(p.campania->>'inicio','')::date,'-infinity') and coalesce(nullif(p.campania->>'fin','')::date,'infinity')
    and (
      p_ciudad is null
      or public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(p_ciudad)
    )
  order by p.id, pp.created_at desc, pp.id;
$function$;

create or replace function public.map_promos(target_city text default null::text)
returns table(id uuid, title text, promo_price numeric, seller_id uuid, business_name text, lat double precision, lon double precision, categoria text)
language sql
stable
as $function$
  select
    p.id,
    p.nombre as title,
    p.precio as promo_price,
    c.id as seller_id,
    c.nombre as business_name,
    st_y(d.localizacion::geometry) as lat,
    st_x(d.localizacion::geometry) as lon,
    public.promosapp_normalize(cat.nombre) as categoria
  from public.promo p
  join public.comercio c on c.id = p.id_comercio
  join public.direccion d on d.id = c.id_direccion
  join public.ciudad ci on ci.id = d.id_ciudad
  join public.promo_publicacion pp on pp.id_promo = p.id
  join public.categoria cat on cat.id = p.id_categoria
  where p.estado in ('PUBLISHED'::public.promo_estado, 'ACTIVE'::public.promo_estado)
    and pp.estado in ('ACTIVE'::public.publicacion_estado, 'CONFIRMED'::public.publicacion_estado)
    and pp.inicio <= now()
    and pp.fin > now()
    and public.promosapp_hoy() = any(pp.fechas)
    and not p.bloqueada and (p.aprobada or p.campania->>'canjeable' is distinct from 'true')
    and coalesce(p.campania->>'disponible','true')='true'
    and public.promosapp_hoy() between coalesce(nullif(p.campania->>'inicio','')::date,'-infinity') and coalesce(nullif(p.campania->>'fin','')::date,'infinity')
    and public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(target_city)
    and c.online = false
  group by p.id, p.nombre, p.precio, c.id, c.nombre, d.localizacion, cat.nombre
  order by c.nombre, p.nombre;
$function$;


revoke all on function public.ah_canje from public,anon,authenticated;
grant execute on function public.ah_canje to service_role;

-- Los totales no dependen del límite de filas devueltas por PostgREST.
create view public.ah_saldo_global with (security_invoker=true) as
 select coalesce(sum(pendiente),0) as pendiente,coalesce(sum(cobrado),0) as cobrado from public.ah_saldos;
revoke all on public.ah_saldo_global from public,anon,authenticated;
grant select on public.ah_saldo_global to service_role;

create function public.ah_metricas(tienda uuid) returns jsonb language sql stable set search_path=public,pg_temp as $$
 with actividad as (
   select e.* from ah_evento e join promo p on p.id=e.promo where p.id_comercio=tienda
 ), cifras as (
   select promo,count(*) filter(where tipo='vista') as vistas,count(distinct usuario) as cuentas,
     count(*) filter(where tipo='ruta') as rutas,count(*) filter(where tipo='compartir') as compartidas,
     count(distinct usuario) filter(where tipo='interes') as interesados
   from actividad group by grouping sets ((promo),())
 ), compras as (
   select promo,count(*) as canjes,sum(compra) as bruto,sum(ahorro) as descuentos,sum(total) as neto
   from ah_movimiento where comercio=tienda and promo is not null group by grouping sets ((promo),())
 ), favoritos as (
   select f.id_promo as promo,count(*) as guardados from favorito f join promo p on p.id=f.id_promo
   where p.id_comercio=tienda group by grouping sets ((f.id_promo),())
 ), resumen as (
   select x.id,jsonb_build_object(
    'Vistas',coalesce(vistas,0),'Cuentas únicas',coalesce(cuentas,0),'Guardados',coalesce(guardados,0),
    'Interesados',coalesce(interesados,0),'Rutas',coalesce(rutas,0),'Compartidas',coalesce(compartidas,0),
    'Canjes',coalesce(canjes,0),'Compras',coalesce(bruto,0),'Descuentos',coalesce(descuentos,0),'Consumo neto',coalesce(neto,0)
   ) as metricas
   from (select id from promo where id_comercio=tienda union all select null::uuid) x
   left join cifras a on a.promo is not distinct from x.id
   left join compras c on c.promo is not distinct from x.id
   left join favoritos f on f.promo is not distinct from x.id
 ), diarios as (
   select (fecha at time zone 'America/Argentina/Buenos_Aires')::date as dia,count(*) as n
   from actividad group by 1 order by 1 desc limit 30
 )
 select jsonb_build_object(
  'total',(select metricas from resumen where id is null),
  'dias',coalesce((select jsonb_object_agg(dia,n) from diarios),'{}'),
  'promos',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'nombre',p.nombre,
    'aprobada',p.aprobada,'estado',p.estado,'campania',jsonb_build_object('canjeable',p.campania->'canjeable'),
    'metricas',r.metricas) order by p.created_at desc) from resumen r join promo p on p.id=r.id),'[]'));
$$;
revoke all on function public.ah_metricas from public,anon,authenticated;
grant execute on function public.ah_metricas to service_role;

-- Ficha editorial sin acceso comercial. No se crea una cuenta ficticia.
alter table public.comercio add column ficha_editorial boolean not null default false;
alter table public.comercio alter column id_vendedor drop not null;
alter table public.comercio add constraint propietario_o_ficha
 check ((id_vendedor is null)=ficha_editorial) not valid;
create function public.ah_proteger_ficha() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user in ('authenticated','anon') and
    (new.ficha_editorial or (tg_op='UPDATE' and (old.ficha_editorial or old.id_vendedor is distinct from new.id_vendedor)))
 then raise exception 'Solo administración puede vincular una ficha'; end if;
 return new;
end $$;
create trigger proteger_ficha before insert or update on public.comercio for each row execute function public.ah_proteger_ficha();

create function public.ah_ficha(actor uuid, tienda uuid, datos jsonb)
 returns uuid language plpgsql set search_path=public,pg_temp as $$
declare ciudad_id uuid; domicilio uuid; titular uuid; accion text;
begin
 perform 1 from ah_rol where usuario=actor and rol='admin' for share;
 if not found then raise exception 'Se requiere administración'; end if;
 if tienda is null then
   select id into strict ciudad_id from ciudad where lower(nombre)='tandil';
   insert into direccion(id,id_ciudad,localizacion,calle,nro)
    values(gen_random_uuid(),ciudad_id,st_setsrid(st_makepoint((datos->>'lon')::float8,(datos->>'lat')::float8),4326)::geography,
      datos->>'calle',datos->>'nro') returning id into domicilio;
   insert into comercio(id,nombre,id_direccion,online,ficha_editorial)
    values(gen_random_uuid(),datos->>'nombre',domicilio,false,true) returning id into tienda;
   accion:='crear ficha';
 else
   titular:=(datos->>'usuario')::uuid;
   perform 1 from usuario where id=titular for update;
   if not found or exists(select 1 from comercio where id_vendedor=titular) then raise exception 'Elegí una cuenta existente sin comercio'; end if;
   update comercio set id_vendedor=titular,ficha_editorial=false where id=tienda and ficha_editorial and id_vendedor is null;
   if not found then raise exception 'La ficha ya tiene titular'; end if;
   update usuario set tipo='V' where id=titular and tipo<>'A';
   accion:='vincular titular';
 end if;
 insert into ah_audit(actor,accion,objeto) values(actor,accion,jsonb_build_object('comercio',tienda,'usuario',titular)::text);
 return tienda;
end $$;
revoke all on function public.ah_ficha from public,anon,authenticated;
grant execute on function public.ah_ficha to service_role;
