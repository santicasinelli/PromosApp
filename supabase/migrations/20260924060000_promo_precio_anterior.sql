-- Precio tachado de la promo. `promosapp_card_base` ya tenía el hueco
-- `original_price`, pero devolvía `null::numeric` hardcodeado, así que nunca
-- se veía el precio anterior tachado. Se agrega la columna real y se enchufa
-- en el return de card_base y de las funciones que la proyectan.
alter table public.promo
  add column if not exists precio_anterior numeric;

comment on column public.promo.precio_anterior is
  'Precio antes de la promoción. Se muestra tachado arriba del precio actual.';

drop function if exists public.listar_promos_home(text, double precision, double precision, integer, integer);
drop function if exists public.buscar_promos(text, text, uuid, integer);
drop function if exists public.nearby_promos(double precision, double precision, integer, integer);
drop function if exists public.promosapp_card_base(text, double precision, double precision);

create or replace function public.promosapp_card_base(
  p_ciudad text default null::text,
  p_lat double precision default null::double precision,
  p_lon double precision default null::double precision
)
RETURNS TABLE(id uuid, title text, image_url text, original_price numeric, promo_price numeric, is_gold boolean, seller jsonb, distance_m double precision, created_at timestamp with time zone, exclusiva boolean, destacada boolean, id_categoria uuid, searchable text, offer_label text, description text)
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
    nullif(btrim(coalesce(p.descripcion, '')), '') as description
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
  p_limite integer default 24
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
  )
  select
    section,
    id,
    title,
    image_url,
    original_price,
    promo_price,
    is_gold,
    seller,
    distance_m,
    offer_label,
    description
  from exclusive_rows
  union all
  select section, id, title, image_url, original_price, promo_price, is_gold, seller, distance_m, offer_label, description
  from featured_rows
  union all
  select section, id, title, image_url, original_price, promo_price, is_gold, seller, distance_m, offer_label, description
  from nearby_rows
  union all
  select section, id, title, image_url, original_price, promo_price, is_gold, seller, distance_m, offer_label, description
  from all_rows;
$function$;

create or replace function public.buscar_promos(
  p_ciudad text,
  p_q text default null,
  p_categoria_id uuid default null,
  p_limite integer default 40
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
  from public.promosapp_card_base(p_ciudad, null, null) b
  where (p_categoria_id is null or b.id_categoria = p_categoria_id)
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
  max_results integer default 12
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
  order by b.distance_m asc
  limit greatest(1, least(coalesce(max_results, 12), 50));
$function$;

grant execute on function public.promosapp_card_base(text, double precision, double precision) to anon, authenticated;
grant execute on function public.listar_promos_home(text, double precision, double precision, integer, integer) to anon, authenticated;
grant execute on function public.buscar_promos(text, text, uuid, integer) to anon, authenticated;
grant execute on function public.nearby_promos(double precision, double precision, integer, integer) to anon, authenticated;
