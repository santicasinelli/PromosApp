-- Extensión aditiva. Las ofertas históricas conservan su significado de "exclusiva".
-- Mantener la duración contratada aunque el catálogo cambie antes del webhook.
alter table public.orden add column dias_plan_comercial integer;
revoke insert,update,delete on public.orden,public.orden_item from anon,authenticated;
grant select,insert,update,delete on public.orden,public.orden_item to service_role;

alter table public.promo add column campania jsonb, add column aprobada boolean not null default false,
 add column bloqueada boolean not null default false, add column revision uuid not null default gen_random_uuid();

create function public.control_campania() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user in ('authenticated','anon') then
   if new.aprobada or new.bloqueada or new.campania is not null or
     (tg_op='UPDATE' and (old.campania is not null or old.bloqueada)) then
     raise exception 'Editar desde el panel comercial';
   end if;
 end if;
 if tg_op='UPDATE' and (new.campania,new.nombre,new.descripcion,new.precio,new.precio_anterior,new.id_comercio,
 new.id_categoria,new.dias_modo,new.dias_semana,new.dias_fechas,new.oferta_personalizada,new.id_oferta,new.canal,new.exclusiva)
 is distinct from (old.campania,old.nombre,old.descripcion,old.precio,old.precio_anterior,old.id_comercio,
 old.id_categoria,old.dias_modo,old.dias_semana,old.dias_fechas,old.oferta_personalizada,old.id_oferta,old.canal,old.exclusiva)
 then new.aprobada:=false; new.revision:=gen_random_uuid(); end if;
 if tg_op='UPDATE' and (new.aprobada,new.bloqueada) is distinct from (old.aprobada,old.bloqueada)
 then new.revision:=gen_random_uuid(); end if;
 return new;
end $$;
create trigger control_campania before insert or update on public.promo for each row execute function public.control_campania();

-- Una lectura directa de favoritos o comercio también debe respetar moderación.
create policy ah_visibilidad on public.promo as restrictive for select to anon,authenticated using (
 (not bloqueada and (aprobada or campania->>'pro' is distinct from 'true')
 and coalesce(campania->>'disponible','true')='true'
 and public.promosapp_hoy() between coalesce(nullif(campania->>'inicio','')::date,'-infinity') and coalesce(nullif(campania->>'fin','')::date,'infinity'))
 or exists(select 1 from public.comercio cm where cm.id=promo.id_comercio and cm.id_vendedor=(select auth.uid()))
);
create table public.ah_config(id int primary key check(id=1), mensual numeric(12,2) not null check(mensual>0),
 precio_comercial numeric(12,2) not null default 24900 check(precio_comercial>0),
 dias_comerciales int not null default 30 check(dias_comerciales between 1 and 366),
 beneficios text not null default '',
 limite_inicial int not null default 10, limite_pro int not null default 10);
insert into public.ah_config(id,mensual) values(1,5000);
create table public.ah_miembro(usuario uuid primary key references auth.users on delete cascade, hasta timestamptz,
 renovar boolean not null default false, suspendido boolean not null default false);
create table public.ah_factura(id uuid primary key default gen_random_uuid(),usuario uuid references auth.users on delete set null,
 monto numeric(12,2) not null check(monto>0), fecha timestamptz not null default now(),
 proveedor text not null, referencia text, estado text not null default 'pendiente' check(estado in ('pendiente','pagada','rechazada','anulada')),
 unique(proveedor,referencia));
create unique index factura_pendiente on public.ah_factura(usuario) where estado='pendiente';
create index factura_usuario on public.ah_factura(usuario,fecha);
create table public.ah_sucursal(id uuid primary key default gen_random_uuid(), comercio uuid not null references public.comercio on delete cascade,
 ciudad uuid not null references public.ciudad, direccion text not null, lat float8 not null check(abs(lat)<=90), lon float8 not null check(abs(lon)<=180), activa boolean not null default true);
create index sucursal_comercio on public.ah_sucursal(comercio);
create table public.ah_codigo(hash text primary key, pin text unique not null, usuario uuid not null references auth.users on delete cascade,
 promo uuid not null references public.promo on delete cascade, revision uuid not null, vence timestamptz not null, unique(usuario,promo));
create table public.ah_movimiento(id uuid primary key default gen_random_uuid(), usuario uuid references auth.users on delete set null,
 comercio uuid, local text not null, categoria text not null, fecha timestamptz not null default clock_timestamp(),
 promo uuid, sucursal uuid, compra numeric(14,2) not null, ahorro numeric(14,2) not null check(ahorro>0 and ahorro<=compra),
 total numeric(14,2) generated always as (compra-ahorro) stored, comprobante text unique,
 check((promo is null)=(comprobante is null)));
create index mov_cupo on public.ah_movimiento(promo,usuario,fecha);
create index mov_usuario on public.ah_movimiento(usuario,fecha);
create index mov_comercio on public.ah_movimiento(comercio,fecha);
create table public.ah_seguir(usuario uuid references auth.users on delete cascade,comercio uuid references public.comercio on delete cascade,primary key(usuario,comercio));
create table public.ah_perfil(usuario uuid primary key references auth.users on delete cascade, ajustes jsonb not null default '{}', token text unique);
create table public.ah_banco(id uuid primary key default gen_random_uuid(), datos jsonb not null,
 revision timestamptz not null default now(), estado text not null default 'pendiente' check(estado in ('pendiente','vigente','vencido')), huella text);
create table public.ah_evento(id bigint generated always as identity primary key, promo uuid not null, usuario uuid,
 tipo text not null check(tipo in ('vista','ruta','compartir')), fecha timestamptz not null default now());
create index eventos_promo on public.ah_evento(promo,fecha);
create table public.ah_aviso(id uuid primary key default gen_random_uuid(), usuario uuid not null references auth.users on delete cascade,
 clave text not null, mensaje text not null, fecha timestamptz not null default now(), enviado boolean not null default false,unique(usuario,clave));
create table public.ah_rol(usuario uuid primary key references auth.users on delete cascade,rol text not null check(rol in ('admin','moderador')));
create table public.ah_audit(id bigint generated always as identity primary key,actor uuid not null,accion text not null,objeto text not null,fecha timestamptz not null default now());
create table public.ah_denuncia(id uuid primary key default gen_random_uuid(),usuario uuid not null references auth.users on delete cascade,promo uuid not null,motivo text not null,resuelta boolean default false,fecha timestamptz default now());
create table public.ah_verificado(comercio uuid primary key references public.comercio on delete cascade, verificado boolean not null);
create table public.ah_intento(actor uuid, ventana timestamptz, veces int not null default 1, primary key(actor,ventana));
do $$ declare t text;
begin
 foreach t in array array['config','miembro','factura','sucursal','codigo','movimiento','seguir','perfil','banco','evento','aviso','rol','audit','denuncia','verificado','intento'] loop
 execute format('alter table public.ah_%I enable row level security',t);
 execute format('revoke all on public.ah_%I from public, anon, authenticated',t);
 execute format('grant select, insert, update, delete on public.ah_%I to service_role',t);
 end loop;
end $$;
grant usage on sequence public.ah_evento_id_seq, public.ah_audit_id_seq to service_role;
revoke update, delete on public.ah_audit from service_role;
revoke update, delete on public.ah_movimiento from service_role;

-- Solo el servidor puede acreditar pagos verificados. Un evento repetido nunca extiende la vigencia.
create function public.ah_pago(f uuid, ref text, importe numeric, resultado text, canal text) returns boolean
 language plpgsql set search_path=public,pg_temp as $$
declare factura ah_factura;
begin
 select * into factura from ah_factura where id=f for update;
 if not found or factura.usuario is null or factura.estado<>'pendiente' or (importe,canal) is distinct from (factura.monto,factura.proveedor)
 or ref is null or ref='' or resultado not in ('pagada','rechazada') then return false; end if;
 update ah_factura set estado=resultado,referencia=ref,fecha=now() where id=f;
 if resultado='pagada' then
 insert into ah_miembro(usuario,hasta,renovar) values(factura.usuario,now()+interval '1 month',canal<>'web')
 on conflict(usuario) do update set hasta=greatest(now(),ah_miembro.hasta)+interval '1 month',renovar=excluded.renovar;
 else update ah_miembro set renovar=false where usuario=factura.usuario;
 end if;
 return true;
end $$;

create function public.ah_limitar(actor_id uuid) returns boolean language sql set search_path=public,pg_temp as $$
 insert into ah_intento as a(actor,ventana) values(actor_id,date_trunc('minute',now()))
 on conflict(actor,ventana) do update set veces=a.veces+1 returning veces<=15
$$;

-- Se bloquea primero la promoción, incluso si hay varios clientes y varias cajas.
create function public.ah_canje(actor uuid, operacion text, oferta uuid default null, secreto text default null, corto text default null,
 importe numeric default null, esperado numeric default null, suc uuid default null, unidades integer default 1)
 returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare
 p promo; c ah_codigo; r jsonb; cliente uuid:=actor; dia date; desde timestamptz;
 usos bigint; globales bigint; acumulado numeric; restante numeric; descuento numeric; info jsonb; recibo uuid; tienda comercio;
begin
 if operacion in ('cotizar','confirmar') then
   select * into c from ah_codigo where hash=secreto or pin=corto;
   if not found then raise exception 'Código inválido'; end if;
   oferta:=c.promo; cliente:=c.usuario;
 elsif operacion not in ('emitir','consultar') or operacion is null then raise exception 'Operación inválida'; end if;
 select * into p from promo where id=oferta for update;
 r:=p.campania;
 if p.id is null or p.bloqueada or not p.aprobada or (r->>'pro') is distinct from 'true' or p.estado not in ('PUBLISHED','ACTIVE')
 then raise exception 'Beneficio no habilitado'; end if;
 select * into tienda from comercio where id=p.id_comercio for share;
 if c.hash is not null then
   if tienda.id_vendedor is distinct from actor or cliente=actor then raise exception 'Comercio no autorizado'; end if;
   perform 1 from ah_codigo where hash=c.hash and revision=p.revision and vence>clock_timestamp() for update;
   if not found then raise exception 'Código vencido o utilizado'; end if;
 end if;
 perform 1 from ah_miembro where usuario=cliente and hasta>clock_timestamp() and not suspendido for share;
 if not found then raise exception 'Necesitás Promos Pro activo'; end if;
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
   insert into ah_codigo values(secreto,corto,cliente,p.id,p.revision,clock_timestamp()+interval '3 minutes')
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
 if operacion='confirmar' then
   if descuento is distinct from esperado then raise exception 'Volvé a calcular el descuento'; end if;
   delete from ah_codigo where hash=c.hash and vence>clock_timestamp();
   if not found then raise exception 'Código vencido'; end if;
   insert into ah_movimiento(usuario,comercio,local,categoria,promo,sucursal,compra,ahorro,comprobante)
    values(cliente,tienda.id,tienda.nombre,coalesce((select nombre from categoria where id=p.id_categoria),'Otros'),p.id,suc,importe,descuento,c.hash)
    returning id into recibo;
 end if;
 return info||jsonb_build_object('compra',importe,'ahorro',descuento,'total',importe-descuento,'saldo',restante-descuento,'recibo',recibo);
end $$;

revoke all on function public.ah_canje, public.ah_limitar, public.ah_pago from public,anon,authenticated;
grant execute on function public.ah_canje, public.ah_limitar, public.ah_pago to service_role;

-- Lecturas públicas y búsqueda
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
    and not p.bloqueada and (p.aprobada or p.campania->>'pro' is distinct from 'true')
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
    and not p.bloqueada and (p.aprobada or p.campania->>'pro' is distinct from 'true')
    and coalesce(p.campania->>'disponible','true')='true'
    and public.promosapp_hoy() between coalesce(nullif(p.campania->>'inicio','')::date,'-infinity') and coalesce(nullif(p.campania->>'fin','')::date,'infinity')
    and public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(target_city)
    and c.online = false
  group by p.id, p.nombre, p.precio, c.id, c.nombre, d.localizacion, cat.nombre
  order by c.nombre, p.nombre;
$function$;

create or replace function public.buscar_promos(
  p_ciudad text,
  p_q text default null,
  p_categoria_id uuid default null,
  p_limite integer default 40,
  p_filtros text[] default null,
  p_lat double precision default null,
  p_lon double precision default null,
  p_radius_m integer default 5000
)
returns table (
  id uuid,
  title text,
  image_url text,
  original_price numeric,
  promo_price numeric,
  is_gold boolean,
  seller jsonb,
  distance_m double precision,
  offer_label text,
  description text,
  exclusiva boolean,
  dias_validos jsonb
)
language sql
stable
as $function$
  select
    b.id,
    b.title,
    b.image_url,
    b.original_price,
    b.promo_price,
    b.is_gold,
    b.seller,
    b.distance_m,
    b.offer_label,
    b.description,
    b.exclusiva,
    b.dias_validos
  from public.promosapp_card_base(p_ciudad, p_lat, p_lon) b
  where (nullif(btrim(p_q),'') is null or strpos(b.searchable,public.promosapp_normalize(btrim(p_q)))>0) and (p_categoria_id is null or b.id_categoria = p_categoria_id)
    -- Filtros materiales: la promo tiene que cumplir TODOS (menos "hoy", que se
    -- evalúa abajo porque no vive en el catálogo).
    and (
      p_filtros is null
      or not exists (
        select 1
        from unnest(p_filtros) f(slug)
        where public.promosapp_normalize(f.slug) <> 'hoy'
          and not public.promosapp_promo_cumple_filtro(
            b.filtros, f.slug, b.distance_m, b.created_at, b.vence, p_radius_m
          )
      )
    )
    -- "Hoy": solo las promos cuyo día válido incluya el día de hoy.
    and (
      not exists (
        select 1
        from unnest(coalesce(p_filtros, '{}'::text[])) f(slug)
        where public.promosapp_normalize(f.slug) = 'hoy'
      )
      or public.promosapp_dias_validos_incluyen(b.dias_validos)
    )
  order by b.created_at desc
  limit greatest(1, least(coalesce(p_limite, 40), 80));
$function$;

grant execute on function public.promosapp_hoy() to anon, authenticated;
grant execute on function public.promosapp_dias_validos_incluyen(jsonb, date) to anon, authenticated;
grant execute on function public.buscar_promos(text, text, uuid, integer, text[], double precision, double precision, integer) to anon, authenticated;

