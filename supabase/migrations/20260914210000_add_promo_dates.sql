-- Add fechas (date[]) to promo_publicacion for specific active dates
alter table public.promo_publicacion
  add column if not exists fechas date[] not null default '{}';

-- Backfill existing rows: generate dates from inicio to fin
update public.promo_publicacion
set fechas = (
  select array_agg(d::date)
  from generate_series(inicio::date, fin::date - interval '1 day', interval '1 day') d
)
where array_length(fechas, 1) is null or array_length(fechas, 1) = 0;

-- Add check constraint: fechas must not be empty
alter table public.promo_publicacion
  drop constraint if exists promo_publicacion_fechas_not_empty,
  add constraint promo_publicacion_fechas_not_empty check (array_length(fechas, 1) > 0);

-- Add fechas to orden_item to store selected dates per order line
alter table public.orden_item
  add column if not exists fechas date[];

-- Index on promo_publicacion.fechas for GIN lookups
create index if not exists idx_promo_publicacion_fechas
  on public.promo_publicacion using gin (fechas);

-- Update promosapp_card_base to check specific active dates
create or replace function public.promosapp_card_base(
  p_ciudad text default null,
  p_lat double precision default null,
  p_lon double precision default null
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
  created_at timestamptz,
  exclusiva boolean,
  destacada boolean,
  id_categoria uuid,
  searchable text
)
language sql
stable
security invoker
as $function$
  with user_point as (
    select case
      when p_lat is null or p_lon is null then null::geography
      else st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography
    end as geog
  )
  select
    p.id,
    p.nombre as title,
    img.path as image_url,
    null::numeric as original_price,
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
    ) as searchable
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
  cross join user_point up
  where p.estado = 'ACTIVE'::public.promo_estado
    and pp.estado = 'ACTIVE'::public.publicacion_estado
    and pp.inicio <= now()
    and pp.fin > now()
    and current_date = any(pp.fechas)
    and (
      p_ciudad is null
      or public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(p_ciudad)
    );
$function$;

-- Drop and recreate map_promos to check specific active dates
drop function if exists public.map_promos(text);

create function public.map_promos(
  target_city text default null
)
returns table (
  id uuid,
  title text,
  promo_price numeric,
  seller_id uuid,
  business_name text,
  lat double precision,
  lon double precision
)
language sql
stable
security invoker
as $function$
  select
    p.id,
    p.nombre as title,
    p.precio as promo_price,
    c.id as seller_id,
    c.nombre as business_name,
    st_y(d.localizacion::geometry) as lat,
    st_x(d.localizacion::geometry) as lon
  from public.promo p
  join public.comercio c on c.id = p.id_comercio
  join public.direccion d on d.id = c.id_direccion
  join public.ciudad ci on ci.id = d.id_ciudad
  join public.promo_publicacion pp on pp.id_promo = p.id
  where p.estado = 'ACTIVE'::public.promo_estado
    and pp.estado = 'ACTIVE'::public.publicacion_estado
    and pp.inicio <= now()
    and pp.fin > now()
    and current_date = any(pp.fechas)
    and public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(target_city)
  group by p.id, p.nombre, p.precio, c.id, c.nombre, d.localizacion
  order by c.nombre, p.nombre;
$function$;

-- Grant permissions
grant execute on function public.map_promos(text) to anon, authenticated;
