alter type public.promo_estado add value if not exists 'PUBLISHED';

create or replace function public.validar_transicion_estado_promo()
returns trigger
language plpgsql
as $function$
begin
  if new.estado is distinct from old.estado
     and new.estado in ('PUBLISHED'::public.promo_estado, 'ACTIVE'::public.promo_estado, 'FINISHED'::public.promo_estado)
     and current_user = 'authenticated'
     and not public.is_admin()
  then
    raise exception 'Solo el backend puede publicar, activar o finalizar una promocion (estado solicitado: %)', new.estado
      using errcode = '42501';
  end if;

  return new;
end;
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
  where p.estado in ('PUBLISHED'::public.promo_estado, 'ACTIVE'::public.promo_estado)
    and pp.estado in ('ACTIVE'::public.publicacion_estado, 'CONFIRMED'::public.publicacion_estado)
    and pp.inicio <= now()
    and pp.fin > now()
    and current_date = any(pp.fechas)
    and (
      p_ciudad is null
      or public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(p_ciudad)
    );
$function$;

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
  where p.estado in ('PUBLISHED'::public.promo_estado, 'ACTIVE'::public.promo_estado)
    and pp.estado in ('ACTIVE'::public.publicacion_estado, 'CONFIRMED'::public.publicacion_estado)
    and pp.inicio <= now()
    and pp.fin > now()
    and current_date = any(pp.fechas)
    and public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(target_city)
  group by p.id, p.nombre, p.precio, c.id, c.nombre, d.localizacion
  order by c.nombre, p.nombre;
$function$;

grant execute on function public.map_promos(text) to anon, authenticated;

create or replace function public.finalizar_promos_expiradas()
returns integer
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_count integer := 0;
  v_row record;
begin
  for v_row in
    select pp.id as pub_id, pp.id_promo
    from public.promo_publicacion pp
    join public.promo p on p.id = pp.id_promo
    where p.estado in ('PUBLISHED'::public.promo_estado, 'ACTIVE'::public.promo_estado)
      and pp.estado in ('ACTIVE'::public.publicacion_estado, 'CONFIRMED'::public.publicacion_estado)
      and (select max(d) from unnest(pp.fechas) d) < current_date
  loop
    update public.promo_publicacion
    set estado = 'FINISHED'::public.publicacion_estado
    where id = v_row.pub_id;

    update public.promo
    set estado = 'FINISHED'::public.promo_estado,
        updated_at = now()
    where id = v_row.id_promo
      and not exists (
        select 1 from public.promo_publicacion pp2
        where pp2.id_promo = v_row.id_promo
          and pp2.id <> v_row.pub_id
          and pp2.estado in ('ACTIVE'::public.publicacion_estado, 'CONFIRMED'::public.publicacion_estado)
      );

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;

grant execute on function public.finalizar_promos_expiradas() to service_role;
