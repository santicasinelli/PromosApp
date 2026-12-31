-- La tarjeta de promo ahora incluye, dentro de seller, la dirección más
-- cercana al usuario (nearest_address), calculada con el mismo criterio que
-- distance_m (la más cercana entre las direcciones de la ciudad consultada).
create or replace function public.promosapp_card_base(
  p_ciudad text default null::text,
  p_lat double precision default null::double precision,
  p_lon double precision default null::double precision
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
  created_at timestamp with time zone,
  exclusiva boolean,
  destacada boolean,
  id_categoria uuid,
  searchable text,
  offer_label text,
  description text,
  filtros text[],
  vence timestamp with time zone,
  dias_validos jsonb
)
language sql
stable
as $function$
  with user_point as (
    select case
      when p_lat is null or p_lon is null then null::geography
      else st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography
    end as geog
  ),
  seller_addresses as (
    select
      cd.id_comercio,
      jsonb_agg(
        jsonb_build_object(
          'id', d.id,
          'calle', d.calle,
          'nro', d.nro,
          'codigo_postal', d.codigo_postal,
          'ciudad', ci.nombre,
          'ciudad_id', ci.id,
          'es_principal', cd.es_principal,
          'orden', cd.orden
        )
        order by cd.es_principal desc, cd.orden asc, cd.created_at asc, d.id
      ) as addresses,
      min(
        case
          when up.geog is not null
            and (
              p_ciudad is null
              or public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(p_ciudad)
            )
            then st_distance(d.localizacion, up.geog)
          else null::double precision
        end
      ) as distance_m,
      bool_or(
        p_ciudad is null
        or public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(p_ciudad)
      ) as in_city
    from public.comercio_direccion cd
    join public.direccion d on d.id = cd.id_direccion
    join public.ciudad ci on ci.id = d.id_ciudad
    cross join user_point up
    group by cd.id_comercio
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
      'city', coalesce(sa.addresses->0->>'ciudad', ''),
      'address', nullif(
        trim(coalesce(sa.addresses->0->>'calle', '') || ' ' || coalesce(sa.addresses->0->>'nro', '')),
        ''
      ),
      'addresses', coalesce(sa.addresses, '[]'::jsonb),
      'nearest_address', na.address,
      'logo_path', c.logo_path,
      'online', c.online
    ) as seller,
    sa.distance_m,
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
    pp.fin as vence,
    case
      when p.dias_modo = 'semana' then jsonb_build_object('modo', 'semana', 'dias', to_jsonb(p.dias_semana))
      when p.dias_modo = 'fechas' then jsonb_build_object('modo', 'fechas', 'fechas', to_jsonb(p.dias_fechas))
      else null
    end as dias_validos
  from public.promo p
  join public.comercio c on c.id = p.id_comercio
  join public.promo_publicacion pp on pp.id_promo = p.id
  left join seller_addresses sa on sa.id_comercio = c.id
  left join lateral (
    select jsonb_build_object(
      'id', d.id,
      'calle', d.calle,
      'nro', d.nro,
      'codigo_postal', d.codigo_postal,
      'ciudad', ci.nombre,
      'ciudad_id', ci.id,
      'es_principal', cd.es_principal,
      'orden', cd.orden
    ) as address
    from public.comercio_direccion cd
    join public.direccion d on d.id = cd.id_direccion
    join public.ciudad ci on ci.id = d.id_ciudad
    cross join user_point up
    where cd.id_comercio = c.id
      and up.geog is not null
      and d.localizacion is not null
      and (
        p_ciudad is null
        or public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(p_ciudad)
      )
    order by
      st_distance(d.localizacion, up.geog) asc,
      cd.es_principal desc,
      cd.orden asc,
      cd.created_at asc,
      d.id
    limit 1
  ) na on true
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
  where p.estado in ('PUBLISHED'::public.promo_estado, 'ACTIVE'::public.promo_estado)
    and pp.estado in ('ACTIVE'::public.publicacion_estado, 'CONFIRMED'::public.publicacion_estado)
    and pp.inicio <= now()
    and pp.fin > now()
    and public.promosapp_hoy() = any(pp.fechas)
    and (
      p_ciudad is null
      or coalesce(sa.in_city, false)
    )
  order by p.id, pp.created_at desc, pp.id;
$function$;

-- Favoritas: distancia + dirección más cercana (mismo formato que card_base).
drop function if exists public.promosapp_distancias_promos(uuid[], double precision, double precision);

create function public.promosapp_distancias_promos(
  p_ids uuid[],
  p_lat double precision,
  p_lon double precision
)
returns table (id uuid, distance_m double precision, nearest_address jsonb)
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
    st_distance(d.localizacion, up.geog) as distance_m,
    jsonb_build_object(
      'id', d.id,
      'calle', d.calle,
      'nro', d.nro,
      'codigo_postal', d.codigo_postal,
      'ciudad', ci.nombre,
      'ciudad_id', ci.id,
      'es_principal', cd.es_principal,
      'orden', cd.orden
    ) as nearest_address
  from public.promo p
  join public.comercio c on c.id = p.id_comercio
  join public.comercio_direccion cd on cd.id_comercio = c.id
  join public.direccion d on d.id = cd.id_direccion
  join public.ciudad ci on ci.id = d.id_ciudad
  cross join user_point up
  where p.id = any(coalesce(p_ids, '{}'::uuid[]))
    and up.geog is not null
    and d.localizacion is not null
    and coalesce(c.online, false) = false
  order by
    p.id,
    st_distance(d.localizacion, up.geog) asc,
    cd.es_principal desc,
    cd.orden asc,
    d.id;
$function$;

grant execute on function public.promosapp_distancias_promos(uuid[], double precision, double precision) to anon, authenticated;
