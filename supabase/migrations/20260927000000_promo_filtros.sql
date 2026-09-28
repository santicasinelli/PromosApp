-- Filtros de promos. Los 9 chips de FilterBar.astro eran decorativos: una
-- lista hardcodeada sin handler, sin query y sin dato detrás. Con esta
-- migración pasan a ser un catálogo en la base:
--
--   filtros      -> los 9 filtros (nombre, slug, icono, orden, activo)
--   promo_filtro -> qué filtros tiene cada promo (PK compuesta, cascade)
--
-- promo_filtro queda como única fuente de verdad. Para los filtros que se
-- derivan de columnas que ya existen (exclusiva, online/enlocal, destacar) se
-- agrega triggers que mantienen la tabla al día, y un backfill inicial. Para
-- los relativos al tiempo (nuevas, vencepronto) hay una función de refresh
-- que corre cada 30 minutos por pg_cron. "Cerca tuyo" no se materializa
-- porque depende de dónde esté mirando el usuario, no de la promo: se calcula
-- siempre contra `distance_m` en el RPC.
create table if not exists public.filtros (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  slug text not null unique,
  icono text,
  orden integer not null default 0,
  activo boolean not null default true,
  created_at timestamp with time zone not null default now()
);

comment on table public.filtros is
  'Catálogo de filtros de la Home. El slug es la clave que viaja por la URL (/buscar?filtro=slug).';
comment on column public.filtros.icono is
  'Nombre del archivo en el bucket público `filtros` (ej: destacadas.webp).';
comment on table public.promo_filtro is
  'Qué filtros tiene cada promo. Se mantiene con triggers + refresh de pg_cron; no se escribe a mano.';

create table if not exists public.promo_filtro (
  id_promo uuid not null references public.promo (id) on delete cascade,
  id_filtro uuid not null references public.filtros (id) on delete cascade,
  created_at timestamp with time zone not null default now(),
  primary key (id_promo, id_filtro)
);

comment on table public.promo_filtro is
  'Qué filtros tiene cada promo. Se mantiene con triggers + refresh de pg_cron; no se escribe a mano.';

-- La PK cubre "filtros de la promo X". Este índice es el que hace el trabajo
-- real cuando se busca al revés ("promos con el filtro cercatuyo").
create index if not exists promo_filtro_filtro_promo_idx
  on public.promo_filtro (id_filtro, id_promo);

-- ---------------------------------------------------------------- RLS + grants
alter table public.filtros enable row level security;
alter table public.promo_filtro enable row level security;

revoke all on table public.filtros, public.promo_filtro from anon, authenticated;
grant select on table public.filtros, public.promo_filtro to anon, authenticated;
grant insert, update, delete on table public.promo_filtro to authenticated;

drop policy if exists "filtros visibles" on public.filtros;
create policy "filtros visibles" on public.filtros
  for select to anon, authenticated
  using (activo);

drop policy if exists "administra filtros" on public.filtros;
create policy "administra filtros" on public.filtros
  for all to authenticated
  using (is_admin())
  with check (is_admin());

drop policy if exists "filtros de promos activas o propios" on public.promo_filtro;
create policy "filtros de promos activas o propias" on public.promo_filtro
  for select to anon, authenticated
  using (
    exists (
      select 1
      from public.promo p
      join public.comercio c on c.id = p.id_comercio
      where p.id = promo_filtro.id_promo
        and (p.estado in ('ACTIVE', 'PUBLISHED') or c.id_vendedor = auth.uid() or is_admin())
    )
  );

drop policy if exists "vendedor administra filtros de sus promos" on public.promo_filtro;
create policy "vendedor administra filtros de sus promos" on public.promo_filtro
  for all to authenticated
  using (
    exists (
      select 1
      from public.promo p
      join public.comercio c on c.id = p.id_comercio
      where p.id = promo_filtro.id_promo
        and (c.id_vendedor = auth.uid() or is_admin())
    )
  )
  with check (
    exists (
      select 1
      from public.promo p
      join public.comercio c on c.id = p.id_comercio
      where p.id = promo_filtro.id_promo
        and (c.id_vendedor = auth.uid() or is_admin())
    )
  );

-- ------------------------------------------------------------------- Catálogo
insert into public.filtros (nombre, slug, icono, orden, activo) values
  ('Destacadas',    'destacadas',   'destacadas.webp',   1, true),
  ('Exclusivas',    'exclusivas',   'exclusivas.webp',   2, true),
  ('Cerca tuyo',    'cercatuyo',    'cercatuyo.webp',    3, true),
  ('Nuevas',        'nuevas',       'nuevas.webp',       4, true),
  ('Vence pronto',  'vencepronto',  'vencepronto.webp',  5, true),
  ('En local',      'enlocal',      'enlocal.webp',      6, true),
  ('Online',        'online',       'online.webp',       7, true),
  ('En efectivo',   'enefectivo',   'enefectivo.webp',   8, true),
  ('Con tarjeta',   'contarjeta',   'contarjeta.webp',   9, true)
on conflict (slug) do update
  set nombre = excluded.nombre,
      icono = excluded.icono,
      orden = excluded.orden;

-- ------------------------------------------------- Mantenimiento de la tabla
-- promo.exclusiva -> filtro "exclusivas"
create or replace function public.promosapp_sync_filtros_promo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    if new.exclusiva then
      insert into public.promo_filtro (id_promo, id_filtro)
      values (new.id, (select id from public.filtros where slug = 'exclusivas'))
      on conflict do nothing;
    end if;
    return null;
  end if;

  if new.exclusiva is distinct from old.exclusiva then
    if new.exclusiva then
      insert into public.promo_filtro (id_promo, id_filtro)
      values (new.id, (select id from public.filtros where slug = 'exclusivas'))
      on conflict do nothing;
    else
      delete from public.promo_filtro
      where id_promo = new.id
        and id_filtro = (select id from public.filtros where slug = 'exclusivas');
    end if;
  end if;
  return null;
end;
$function$;

drop trigger if exists promo_sync_filtros_promo on public.promo;
create trigger promo_sync_filtros_promo
  after insert or update of exclusiva on public.promo
  for each row execute function public.promosapp_sync_filtros_promo();

-- comercio.online -> "online" / "enlocal" en todas sus promos
create or replace function public.promosapp_sync_filtros_comercio()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.online is not distinct from old.online then
    return null;
  end if;

  delete from public.promo_filtro pf
  where pf.id_filtro in (select id from public.filtros where slug in ('enlocal', 'online'))
    and pf.id_promo in (select id from public.promo where id_comercio = new.id);

  insert into public.promo_filtro (id_promo, id_filtro)
  select p.id, f.id
  from public.promo p
  cross join public.filtros f
  where p.id_comercio = new.id
    and f.slug = (case when new.online then 'online' else 'enlocal' end)
  on conflict do nothing;

  return null;
end;
$function$;

drop trigger if exists comercio_sync_filtros on public.comercio;
create trigger comercio_sync_filtros
  after update of online on public.comercio
  for each row execute function public.promosapp_sync_filtros_comercio();

-- promo_publicacion.destacar -> filtro "destacadas". Se recalcula entero para
-- el promo, así el trigger se auto-cura si una publicación deja de estar
-- destacada o se cancela.
create or replace function public.promosapp_sync_filtros_publicacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_promo uuid := coalesce(new.id_promo, old.id_promo);
begin
  if exists (
    select 1
    from public.promo_publicacion pp
    where pp.id_promo = v_promo
      and pp.destacar
      and pp.estado in ('ACTIVE', 'CONFIRMED')
  ) then
    insert into public.promo_filtro (id_promo, id_filtro)
    values (v_promo, (select id from public.filtros where slug = 'destacadas'))
    on conflict do nothing;
  else
    delete from public.promo_filtro
    where id_promo = v_promo
      and id_filtro = (select id from public.filtros where slug = 'destacadas');
  end if;
  return null;
end;
$function$;

drop trigger if exists publicacion_sync_filtros on public.promo_publicacion;
create trigger publicacion_sync_filtros
  after insert or update of destacar or delete on public.promo_publicacion
  for each row execute function public.promosapp_sync_filtros_publicacion();

-- Filtros relativos al tiempo: no se pueden mantener con trigger porque
-- dependen de `now()`. Esta función los recalcula y la programamos cada 30
-- minutos. "cercatuyo" no entra acá: depende del usuario que mira.
create or replace function public.promosapp_refrescar_filtros_relativos()
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_nuevas uuid;
  v_vence uuid;
begin
  select id into v_nuevas from public.filtros where slug = 'nuevas';
  select id into v_vence from public.filtros where slug = 'vencepronto';
  if v_nuevas is null or v_vence is null then
    return;
  end if;

  delete from public.promo_filtro where id_filtro in (v_nuevas, v_vence);

  insert into public.promo_filtro (id_promo, id_filtro)
  select p.id, v_nuevas
  from public.promo p
  where p.estado in ('PUBLISHED', 'ACTIVE')
    and p.created_at >= now() - interval '7 days'
  on conflict do nothing;

  insert into public.promo_filtro (id_promo, id_filtro)
  select distinct pp.id_promo, v_vence
  from public.promo_publicacion pp
  join public.promo p on p.id = pp.id_promo
  where p.estado in ('PUBLISHED', 'ACTIVE')
    and pp.estado in ('ACTIVE', 'CONFIRMED')
    and pp.fin > now()
    and pp.fin <= now() + interval '48 hours'
    and current_date = any (pp.fechas)
  on conflict do nothing;
end;
$function$;

-- ------------------------------------------------------------------- Backfill
insert into public.promo_filtro (id_promo, id_filtro)
select p.id, f.id
from public.promo p
cross join public.filtros f
where f.slug = 'exclusivas' and p.exclusiva
on conflict do nothing;

insert into public.promo_filtro (id_promo, id_filtro)
select p.id, f.id
from public.promo p
join public.comercio c on c.id = p.id_comercio
cross join public.filtros f
where f.slug = (case when c.online then 'online' else 'enlocal' end)
on conflict do nothing;

insert into public.promo_filtro (id_promo, id_filtro)
select distinct pp.id_promo, f.id
from public.promo_publicacion pp
cross join public.filtros f
where f.slug = 'destacadas'
  and pp.destacar
  and pp.estado in ('ACTIVE', 'CONFIRMED')
on conflict do nothing;

select public.promosapp_refrescar_filtros_relativos();

do $cron$
begin
  if not exists (select 1 from cron.job where jobname = 'promosapp-filtros-relativos') then
    perform cron.schedule(
      'promosapp-filtros-relativos',
      '17,47 * * * *',
      'select public.promosapp_refrescar_filtros_relativos()'
    );
  end if;
end;
$cron$;

-- ------------------------------------------- Predicado de filtro en el RPC
-- La fila de promo_filtro es la puerta de entrada (aprovecha el índice), pero
-- para los tres filtros relativos no alcanza: la fila dice que la promo fue
-- marcada como "nuevas", no que lo siga siendo hoy. Por eso el RPC revalida
-- la condición temporal/espacial antes de devolver la promo.
create or replace function public.promosapp_promo_cumple_filtro(
  p_filtros text[],
  p_slug text,
  p_distance_m double precision,
  p_created_at timestamp with time zone,
  p_vence timestamp with time zone,
  p_radius_m integer default 5000
)
returns boolean
language sql
stable
as $function$
  select
    nullif(public.promosapp_normalize(p_slug), '') is null
    or (
      public.promosapp_normalize(p_slug) = any (coalesce(p_filtros, '{}'::text[]))
      and case public.promosapp_normalize(p_slug)
        when 'cercatuyo' then p_distance_m is not null
          and p_distance_m <= greatest(100, coalesce(p_radius_m, 5000))
        when 'nuevas' then p_created_at >= now() - interval '7 days'
        when 'vencepronto' then p_vence is not null
          and p_vence <= now() + interval '48 hours'
        else true
      end
    );
$function$;

revoke all on function public.promosapp_promo_cumple_filtro(text[], text, double precision, timestamp with time zone, timestamp with time zone, integer) from public;
grant execute on function public.promosapp_promo_cumple_filtro(text[], text, double precision, timestamp with time zone, timestamp with time zone, integer) to anon, authenticated;

-- -------------------------------------------- card_base + RPCs con filtros
-- CREATE OR REPLACE no cambia el return type, así que hay que dropear las
-- cuatro funciones (y en orden: las que dependen primero).
drop function if exists public.listar_promos_home(text, double precision, double precision, integer, integer);
drop function if exists public.buscar_promos(text, text, uuid, integer);
drop function if exists public.nearby_promos(double precision, double precision, integer, integer);
drop function if exists public.promosapp_card_base(text, double precision, double precision);

create or replace function public.promosapp_card_base(
  p_ciudad text default null::text,
  p_lat double precision default null::double precision,
  p_lon double precision default null::double precision
)
RETURNS TABLE(id uuid, title text, image_url text, original_price numeric, promo_price numeric, is_gold boolean, seller jsonb, distance_m double precision, created_at timestamp with time zone, exclusiva boolean, destacada boolean, id_categoria uuid, searchable text, offer_label text, description text, filtros text[], vence timestamp with time zone)
LANGUAGE sql
STABLE
AS $function$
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
      'address', trim(coalesce(d.calle, '') || ' ' || coalesce(d.nro, ''))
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
      concat_ws(' ', p.nombre, p.descripcion, c.nombre, cat.nombre, ofe.nombre, p.oferta_personalizada)
    ) as searchable,
    nullif(btrim(coalesce(p.oferta_personalizada, ofe.nombre, '')), '') as offer_label,
    nullif(btrim(coalesce(p.descripcion, '')), '') as description,
    coalesce(fl.filtros, '{}'::text[]) as filtros,
    pp.fin as vence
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
    and current_date = any(pp.fechas)
    and (
      p_ciudad is null
      or public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(p_ciudad)
    )
  order by p.id, pp.created_at desc, pp.id;
$function$;

create or replace function public.listar_promos_home(
  p_ciudad text,
  p_lat double precision default null,
  p_lon double precision default null,
  p_radius_m integer default 5000,
  p_limite integer default 24,
  p_filtro text default null
)
returns table (
  section text,
  id uuid,
  title text,
  image_url text,
  original_price numeric,
  promo_price numeric,
  is_gold boolean,
  seller jsonb,
  distance_m double precision,
  offer_label text,
  description text
)
language sql
stable
security invoker
as $function$
  with base as (
    select *
    from public.promosapp_card_base(p_ciudad, p_lat, p_lon)
  ),
  exclusive_rows as (
    select 'exclusive'::text as section, b.*
    from base b
    where b.exclusiva
    order by b.created_at desc
    limit greatest(1, least(coalesce(p_limite, 24), 50))
  ),
  featured_rows as (
    select 'featured'::text as section, b.*
    from base b
    where b.destacada
    order by b.created_at desc
    limit greatest(1, least(coalesce(p_limite, 24), 50))
  ),
  nearby_rows as (
    select 'nearby'::text as section, b.*
    from base b
    where b.distance_m is not null
      and b.distance_m <= greatest(100, coalesce(p_radius_m, 5000))
    order by b.distance_m asc
    limit greatest(1, least(coalesce(p_limite, 24), 50))
  ),
  all_rows as (
    select 'all'::text as section, b.*
    from base b
    order by b.created_at desc
    limit greatest(1, least(coalesce(p_limite, 24), 50))
  ),
  combined as (
    select * from exclusive_rows
    union all
    select * from featured_rows
    union all
    select * from nearby_rows
    union all
    select * from all_rows
  )
  select
    c.section,
    c.id,
    c.title,
    c.image_url,
    c.original_price,
    c.promo_price,
    c.is_gold,
    c.seller,
    c.distance_m,
    c.offer_label,
    c.description
  from combined c
  where public.promosapp_promo_cumple_filtro(
    c.filtros, p_filtro, c.distance_m, c.created_at, c.vence, p_radius_m
  );
$function$;

create or replace function public.buscar_promos(
  p_ciudad text,
  p_q text default null,
  p_categoria_id uuid default null,
  p_limite integer default 40,
  p_filtro text default null,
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
  description text
)
language sql
stable
security invoker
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
    b.description
  from public.promosapp_card_base(p_ciudad, p_lat, p_lon) b
  where (p_categoria_id is null or b.id_categoria = p_categoria_id)
    and public.promosapp_promo_cumple_filtro(
      b.filtros, p_filtro, b.distance_m, b.created_at, b.vence, p_radius_m
    )
    and (
      p_q is null
      or length(trim(p_q)) = 0
      or b.searchable like '%' || public.promosapp_normalize(p_q) || '%'
    )
  order by b.created_at desc
  limit greatest(1, least(coalesce(p_limite, 40), 80));
$function$;

create or replace function public.nearby_promos(
  user_lat double precision,
  user_lon double precision,
  radius_m integer default 5000,
  max_results integer default 12,
  p_filtro text default null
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
  description text
)
language sql
stable
security invoker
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
    b.description
  from public.promosapp_card_base(null, user_lat, user_lon) b
  where b.distance_m is not null
    and b.distance_m <= greatest(100, coalesce(radius_m, 5000))
    and public.promosapp_promo_cumple_filtro(
      b.filtros, p_filtro, b.distance_m, b.created_at, b.vence, radius_m
    )
  order by b.distance_m asc
  limit greatest(1, least(coalesce(max_results, 12), 50));
$function$;

grant execute on function public.promosapp_card_base(text, double precision, double precision) to anon, authenticated;
grant execute on function public.listar_promos_home(text, double precision, double precision, integer, integer, text) to anon, authenticated;
grant execute on function public.buscar_promos(text, text, uuid, integer, text, double precision, double precision, integer) to anon, authenticated;
grant execute on function public.nearby_promos(double precision, double precision, integer, integer, text) to anon, authenticated;
