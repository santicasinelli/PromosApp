-- Tarjetas (Home, búsqueda, favoritas, etc.): una promo aparece una sola vez
-- aunque el comercio tenga varias direcciones. El `seller` incluye todas las
-- direcciones; `city`/`address` quedan con la principal por compatibilidad.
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

-- Mapa: una fila por promo y por dirección del comercio. Así el mismo comercio
-- aparece en cada una de sus direcciones (con las mismas promos en cada pin).
drop function if exists public.map_promos(text);

create function public.map_promos(target_city text default null::text)
returns table (
  id uuid,
  title text,
  promo_price numeric,
  seller_id uuid,
  business_name text,
  lat double precision,
  lon double precision,
  categoria text,
  logo_path text,
  direccion_id uuid,
  direccion text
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
    public.promosapp_normalize(cat.nombre) as categoria,
    c.logo_path,
    d.id as direccion_id,
    nullif(trim(coalesce(d.calle, '') || ' ' || coalesce(d.nro, '')), '') as direccion
  from public.promo p
  join public.comercio c on c.id = p.id_comercio
  join public.comercio_direccion cd on cd.id_comercio = c.id
  join public.direccion d on d.id = cd.id_direccion
  join public.ciudad ci on ci.id = d.id_ciudad
  join public.promo_publicacion pp on pp.id_promo = p.id
  join public.categoria cat on cat.id = p.id_categoria
  where p.estado in ('PUBLISHED'::public.promo_estado, 'ACTIVE'::public.promo_estado)
    and pp.estado in ('ACTIVE'::public.publicacion_estado, 'CONFIRMED'::public.publicacion_estado)
    and pp.inicio <= now()
    and pp.fin > now()
    and public.promosapp_hoy() = any(pp.fechas)
    and public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(target_city)
    and c.online = false
  group by p.id, p.nombre, p.precio, c.id, c.nombre, d.id, d.localizacion, d.calle, d.nro, cat.nombre, c.logo_path
  order by c.nombre, p.nombre, d.id;
$function$;

grant execute on function public.map_promos(text) to anon, authenticated;

-- Alta de comercio desde /seller/nuevo-comercio (versión con web).
create or replace function public.registrar_comercio(
  p_nombre text,
  p_descripcion text default null::text,
  p_id_ciudad uuid default null::uuid,
  p_calle text default null::text,
  p_nro text default null::text,
  p_codigo_postal text default null::text,
  p_lat double precision default null::double precision,
  p_lon double precision default null::double precision,
  p_online boolean default false,
  p_web text default null::text
)
returns table(id uuid, nombre text)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_direccion_id uuid;
  v_comercio_id uuid;
begin
  if v_user_id is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;

  if not exists (select 1 from public.usuario u where u.id = v_user_id) then
    raise exception 'El perfil de usuario no existe para %', v_user_id;
  end if;

  if length(trim(coalesce(p_nombre, ''))) = 0 then
    raise exception 'El nombre del comercio es obligatorio';
  end if;

  update public.usuario
  set tipo = 'V'::public.usuario_tipo
  where usuario.id = v_user_id
    and usuario.tipo <> 'A'::public.usuario_tipo;

  if coalesce(p_online, false) and length(trim(coalesce(p_web, ''))) = 0 then
    raise exception 'La web es obligatoria para comercios online';
  end if;

  if coalesce(p_online, false) then
    v_direccion_id := null;
  else
    if p_id_ciudad is null or p_lat is null or p_lon is null or length(trim(coalesce(p_calle, ''))) = 0 then
      raise exception 'La ciudad, calle y coordenadas son obligatorias para comercios fisicos';
    end if;

    insert into public.direccion (
      id_ciudad,
      localizacion,
      codigo_postal,
      calle,
      nro
    )
    values (
      p_id_ciudad,
      public.st_setsrid(public.st_makepoint(p_lon, p_lat), 4326)::public.geography,
      nullif(trim(coalesce(p_codigo_postal, '')), ''),
      trim(p_calle),
      nullif(trim(coalesce(p_nro, '')), '')
    )
    returning direccion.id into v_direccion_id;
  end if;

  insert into public.comercio (
    id_vendedor,
    nombre,
    descripcion,
    online,
    web
  )
  values (
    v_user_id,
    trim(p_nombre),
    nullif(trim(coalesce(p_descripcion, '')), ''),
    coalesce(p_online, false),
    case when coalesce(p_online, false)
      then nullif(trim(p_web), '')
      else null
    end
  )
  returning comercio.id into v_comercio_id;

  if v_direccion_id is not null then
    insert into public.comercio_direccion (id_comercio, id_direccion, es_principal, orden)
    values (v_comercio_id, v_direccion_id, true, 0);
  end if;

  return query
  select c.id, c.nombre
  from public.comercio c
  where c.id = v_comercio_id;
end;
$function$;

-- Compatibilidad con la versión anterior de registrar_comercio (sin web).
create or replace function public.registrar_comercio(
  p_nombre text,
  p_descripcion text default null::text,
  p_id_ciudad uuid default null::uuid,
  p_calle text default null::text,
  p_nro text default null::text,
  p_codigo_postal text default null::text,
  p_lat double precision default null::double precision,
  p_lon double precision default null::double precision,
  p_online boolean default false
)
returns table(id uuid, nombre text)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_direccion_id uuid;
  v_comercio_id uuid;
begin
  if v_user_id is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;

  if not exists (select 1 from public.usuario u where u.id = v_user_id) then
    raise exception 'El perfil de usuario no existe para %', v_user_id;
  end if;

  if length(trim(coalesce(p_nombre, ''))) = 0 then
    raise exception 'El nombre del comercio es obligatorio';
  end if;

  update public.usuario
  set tipo = 'V'::public.usuario_tipo
  where usuario.id = v_user_id
    and usuario.tipo <> 'A'::public.usuario_tipo;

  if coalesce(p_online, false) then
    v_direccion_id := null;
  else
    if p_id_ciudad is null or p_lat is null or p_lon is null or length(trim(coalesce(p_calle, ''))) = 0 then
      raise exception 'La ciudad, calle y coordenadas son obligatorias para comercios fisicos';
    end if;

    insert into public.direccion (
      id_ciudad,
      localizacion,
      codigo_postal,
      calle,
      nro
    )
    values (
      p_id_ciudad,
      public.st_setsrid(public.st_makepoint(p_lon, p_lat), 4326)::public.geography,
      nullif(trim(coalesce(p_codigo_postal, '')), ''),
      trim(p_calle),
      nullif(trim(coalesce(p_nro, '')), '')
    )
    returning direccion.id into v_direccion_id;
  end if;

  insert into public.comercio (
    id_vendedor,
    nombre,
    descripcion,
    online
  )
  values (
    v_user_id,
    trim(p_nombre),
    nullif(trim(coalesce(p_descripcion, '')), ''),
    coalesce(p_online, false)
  )
  returning comercio.id into v_comercio_id;

  if v_direccion_id is not null then
    insert into public.comercio_direccion (id_comercio, id_direccion, es_principal, orden)
    values (v_comercio_id, v_direccion_id, true, 0);
  end if;

  return query
  select c.id, c.nombre
  from public.comercio c
  where c.id = v_comercio_id;
end;
$function$;
