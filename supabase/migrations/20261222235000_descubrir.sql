-- Descubrir. Las señales de exploración nunca escriben en la contabilidad.
create table public.ah_gusto(
 usuario uuid references auth.users on delete cascade,
 promo uuid references public.promo on delete cascade,
 fecha timestamptz not null default now(),primary key(usuario,promo)
);
create index gusto_promo on public.ah_gusto(promo);
alter table public.ah_gusto enable row level security;
revoke all on public.ah_gusto from public,anon,authenticated;
grant select,insert,delete on public.ah_gusto to service_role;
alter table public.favorito add column desde_descubrir boolean not null default false;

alter table public.ah_evento drop constraint ah_evento_tipo_check,
 add column descubrir boolean not null default false,
 add column tiempo_ms int check(tiempo_ms between 0 and 300000),
 add column visita uuid,
 add column emision text,
 add check(tipo in ('vista','interes','compartir','ruta','comercio','cupon')),
 add check((tipo='cupon')=(emision is not null));
create unique index visita_descubrir on public.ah_evento(visita) where visita is not null;
create index historial_descubrir on public.ah_evento(usuario,fecha desc) where usuario is not null;
create index interacciones_descubrir on public.ah_evento(promo,tipo) where descubrir;
create index emision_descubrir on public.ah_evento(emision) where emision is not null;

-- Atribuir la emisión en la misma transacción. El HMAC permanece del lado servidor.
create function public.ah_emitir_descubrir(actor uuid,oferta uuid,secreto text,corto text)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare resultado jsonb;
begin
 resultado:=ah_canje(actor,'emitir',oferta,secreto,corto);
 insert into ah_evento(promo,usuario,tipo,descubrir,emision) values(oferta,actor,'cupon',true,secreto);
 return resultado;
end $$;

-- Una vista por visita. El cliente completa el tiempo visible al pasar de publicación.
create function public.ah_senal(actor uuid,oferta uuid,accion text,clave uuid,tiempo int)
returns boolean language plpgsql set search_path=public,pg_temp as $$
begin
 if accion='duracion' then
   update ah_evento set tiempo_ms=greatest(tiempo_ms,tiempo) where visita=clave and promo=oferta
    and usuario is not distinct from actor and descubrir and tipo='vista' and fecha>now()-interval '1 day';
   return found;
 end if;
 if accion in ('gusta','quitar') and actor is null then raise exception 'Ingresá a tu cuenta'; end if;
 if accion='quitar' then
   delete from ah_gusto where usuario=actor and promo=oferta;
   return true;
 end if;
 if not exists(select 1 from promosapp_card_base(null) where id=oferta) then return false; end if;
 if accion='gusta' then
   insert into ah_gusto(usuario,promo) values(actor,oferta) on conflict do nothing;
 elsif accion='vista' and clave is not null then
   insert into ah_evento(usuario,promo,tipo,visita,descubrir,tiempo_ms)
    values(actor,oferta,'vista',clave,true,tiempo) on conflict do nothing;
 elsif accion in ('ruta','compartir','comercio') then
   insert into ah_evento(usuario,promo,tipo,descubrir) values(actor,oferta,accion,true);
 else raise exception 'Señal inválida'; end if;
 return true;
end $$;

-- Cursor por distancia o por fecha e ID. Ordenar cada lote por afinidad sin
-- desplazar el cursor cuando cambian los gustos durante el recorrido.
create function public.ah_descubrir(actor uuid,ciudad_elegida text,modo text,latitud float8,longitud float8,
 foco uuid,despues jsonb,cantidad integer)
returns jsonb language sql stable set search_path=public,pg_temp as $$
with reloj as (
 select promosapp_hoy() as dia,extract(hour from now() at time zone 'America/Argentina/Buenos_Aires')::int as hora
), perfil as (
 select coalesce((select ajustes from ah_perfil where usuario=actor),'{}') as pref
), historial as (
 select promo,case tipo when 'compartir' then 5 when 'interes' then 4 when 'vista' then
 case when tiempo_ms>=8000 then 3 else 0 end else 1 end as puntos,
 tipo='vista' and fecha>now()-interval '2 days' as reciente from ah_evento
 where usuario=actor and fecha>now()-interval '30 days'
 union all select promo,6,false from ah_gusto where usuario=actor
 union all select id_promo,7,false from favorito where id_usuario=actor
 union all select promo,9,false from ah_movimiento where usuario=actor and promo is not null
), afinidad as materialized (
 select h.*,p.id_comercio,p.id_categoria from historial h join promo p on p.id=h.promo
), candidatas as (
 select b.*,coalesce(s.distancia,b.distance_m) as metros,s.direccion as sucursal,s.id as sucursal_id,
 least(b.vence, (nullif(b.seller->'campania'->>'fin','')::date+1)::timestamp at time zone 'America/Argentina/Buenos_Aires') as fin,
 coalesce(b.id=foco,false) as elegida
 from promosapp_card_base(case when modo='vos' and foco is not null and despues is null then null else ciudad_elegida end,latitud,longitud) b
 cross join reloj r
 left join lateral (
   select u.id,u.direccion,case when latitud is not null then
    st_distance(st_setsrid(st_makepoint(u.lon,u.lat),4326)::geography,
     st_setsrid(st_makepoint(longitud,latitud),4326)::geography) end as distancia
   from ah_sucursal u join ciudad ci on ci.id=u.ciudad
   where u.comercio=(b.seller->>'id')::uuid and u.activa and (b.seller->'campania'->'sucursales') ? u.id::text
    and ((modo='vos' and b.id=foco) or lower(ci.nombre)=lower(ciudad_elegida)) order by distancia,u.id limit 1
 ) s on true
 where ((modo='vos' and b.id=foco) or lower(b.seller->>'city')=lower(ciudad_elegida))
 and (coalesce(jsonb_array_length(b.seller->'campania'->'sucursales'),0)=0 or s.id is not null)
 and (b.dias_validos is null
   or (b.dias_validos->'dias') @> to_jsonb(extract(isodow from r.dia)::int)
   or (b.dias_validos->'fechas') ? r.dia::text)
), orden as (
 select c.*,case when modo='cerca' then round(metros)::bigint else -floor(extract(epoch from created_at)*1000)::bigint end as k
 from candidatas c cross join reloj r
 where (not elegida or despues is null)
 and (modo<>'cerca' or (metros is not null and metros<=5000 and seller->>'online' is distinct from 'true'))
 and (modo<>'hoy' or ((fin-interval '1 microsecond') at time zone 'America/Argentina/Buenos_Aires')::date=r.dia)
), lote as materialized (
 select * from orden where despues is null or (k,id)>((despues->>'k')::bigint,(despues->>'id')::uuid)
 order by elegida desc,k,id limit cantidad+1
), pagina as (
 select * from lote order by elegida desc,k,id limit cantidad
), datos as (
 select p.id,p.k,p.elegida,
 (to_jsonb(p)-'searchable'-'k'-'elegida'-'metros')||jsonb_build_object(
 'distance_m',round(p.metros),'vence',p.fin,'categoria',cat.nombre,'gustada',g.usuario is not null,
 'verificado',coalesce(v.verificado,false),'banco',banco.medio,
 'preferida',coalesce(position(lower(cat.nombre) in lower(perfil.pref->>'categorias'))>0,false),
 'afinidad',coalesce((select least(sum(puntos),25) from afinidad a where a.id_categoria=p.id_categoria),0),
 'reciente',exists(select 1 from afinidad a where a.promo=p.id and a.reciente),
 'conocido',exists(select 1 from afinidad a where a.id_comercio=(p.seller->>'id')::uuid)
 ) as ficha
 from pagina p cross join perfil cross join reloj r
 left join categoria cat on cat.id=p.id_categoria
 left join ah_verificado v on v.comercio=(p.seller->>'id')::uuid
 left join ah_gusto g on g.usuario=actor and g.promo=p.id
 left join lateral (
  select datos->>'medio' as medio from ah_banco
   where estado='vigente' and datos->>'promo'=p.id::text and datos->>'comercio'=p.seller->>'id'
   and datos->>'sucursal' is not distinct from p.sucursal_id::text
   and (perfil.pref->'medios') ? (datos->>'medio')
   and r.dia between (datos->>'inicio')::date and (datos->>'fin')::date
   and datos->'dias' @> to_jsonb(extract(isodow from r.dia)::int)
   order by revision desc limit 1
 ) banco on true
)
select jsonb_build_object('items',coalesce((select jsonb_agg(ficha order by elegida desc,k,id) from datos),'[]'),
 'cursor',case when (select count(*) from lote)>cantidad then
 (select jsonb_build_object('k',k,'id',id) from pagina order by elegida,k desc,id desc limit 1) end);
$$;

-- Separar el embudo de Descubrir de los totales históricos del comercio.
alter function public.ah_metricas(uuid) rename to ah_metricas_base;
create function public.ah_metricas(tienda uuid) returns jsonb language sql stable set search_path=public,pg_temp as $$
with base as (select ah_metricas_base(tienda) as doc),
 hechos as (
 select e.promo,e.usuario,e.tipo,e.tiempo_ms,m.id as canje,c.monto
 from ah_evento e join promo p on p.id=e.promo
 left join ah_movimiento m on m.comprobante=e.emision and m.promo=e.promo and m.comercio=tienda
 left join ah_comision c on c.id=m.id
 where p.id_comercio=tienda and e.descubrir
 union all select g.promo,g.usuario,'gusto',null,null,null from ah_gusto g join promo p on p.id=g.promo where p.id_comercio=tienda
 union all select f.id_promo,f.id_usuario,'guardado',null,null,null from favorito f join promo p on f.id_promo=p.id
 where p.id_comercio=tienda and f.desde_descubrir
), resumen as (
 select promo,count(*) filter(where tipo='vista') as vistas,
 count(distinct usuario) filter(where tipo='vista') as cuentas,
 coalesce(round(avg(tiempo_ms) filter(where tipo='vista')/1000,1),0) as segundos,
 count(*) filter(where tipo='gusto') as gustos,count(*) filter(where tipo='guardado') as guardados,
 count(*) filter(where tipo='compartir') as compartidas,count(*) filter(where tipo='ruta') as rutas,
 count(*) filter(where tipo='comercio') as visitas,count(*) filter(where tipo='cupon') as cupones,
 count(canje) as canjes,coalesce(sum(monto),0) as comisiones
 from hechos group by grouping sets ((promo),())
), numeros as (
 select promo,jsonb_build_object('Vistas',vistas,'Cuentas únicas',cuentas,'Segundos por vista',segundos,
 'Me gusta',gustos,'Guardados',guardados,'Compartidas',compartidas,'Cómo llegar',rutas,
 'Visitas al comercio',visitas,'Cupones generados',cupones,'Canjes',canjes,'Comisiones',comisiones,
 'Conversión',coalesce(round(100.0*canjes/nullif(vistas,0),2),0)||'%') as indicadores from resumen
)
select doc||jsonb_build_object('descubrir',(select indicadores from numeros where promo is null),
 'promos',coalesce((select jsonb_agg(x||jsonb_build_object('descubrir',n.indicadores) order by pos)
 from jsonb_array_elements(doc->'promos') with ordinality as t(x,pos)
 left join numeros n on n.promo=(x->>'id')::uuid),'[]')) from base;
$$;
revoke all on function public.ah_metricas,public.ah_emitir_descubrir,public.ah_senal,public.ah_descubrir from public,anon,authenticated;
grant execute on function public.ah_metricas,public.ah_emitir_descubrir,public.ah_senal,public.ah_descubrir to service_role;
