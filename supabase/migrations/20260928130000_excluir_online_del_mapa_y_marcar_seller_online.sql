-- Un comercio online (comercio.online = true) no tiene local físico: no debe
-- tener distancia ni aparecer en el mapa. Ya era así en la práctica porque se
-- crea sin id_direccion (ver alta_comercio), pero se deja explícito:
--
--   1) map_promos: nunca devuelve pines de comercios online, aunque por
--      inconsistencia tuvieran una dirección cargada.
--   2) promosapp_card_base: agrega seller.online al jsonb para que el front
--      sepa si el comercio es solo online y decida qué mostrar (ocultar
--      "Ver en mapa", distancia, etc.).

create or replace function public.map_promos(target_city text default null::text)
returns table (
  id uuid,
  title text,
  promo_price numeric,
  seller_id uuid,
  business_name text,
  lat double precision,
  lon double precision,
  categoria text
)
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
    and current_date = any(pp.fechas)
    and public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(target_city)
    and c.online = false
  group by p.id, p.nombre, p.precio, c.id, c.nombre, d.localizacion, cat.nombre
  order by c.nombre, p.nombre;
$function$;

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
  searchable text,
  offer_label text,
  description text,
  filtros text[],
  vence timestamptz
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
      'online', c.online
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