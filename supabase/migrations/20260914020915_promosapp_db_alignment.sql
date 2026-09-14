-- PromosApp DB alignment with the documented Spanish schema.
-- - Keeps draft promos incomplete until publish time.
-- - Adds read RPCs consumed by the web app.
-- - Moves seller onboarding role changes into a controlled function.
-- - Tightens client grants now that RLS policies exist.

alter table public.promo
  alter column estado set default 'DRAFT'::public.promo_estado;

alter table public.promo
  drop constraint if exists promo_oferta_check;

alter table public.promo
  add constraint promo_oferta_check
  check (
    estado = 'DRAFT'::public.promo_estado
    or (
      (id_oferta is not null and oferta_personalizada is null)
      or (
        id_oferta is null
        and oferta_personalizada is not null
        and length(trim(oferta_personalizada)) > 0
      )
    )
  );

create unique index if not exists promo_imagen_id_promo_orden_key
  on public.promo_imagen (id_promo, orden);

create or replace function public.validar_transicion_estado_promo()
returns trigger
language plpgsql
as $function$
begin
  if new.estado is distinct from old.estado
     and new.estado in ('ACTIVE'::public.promo_estado, 'FINISHED'::public.promo_estado)
     and current_user = 'authenticated'
     and not public.is_admin()
  then
    raise exception 'Solo el backend puede activar o finalizar una promocion (estado solicitado: %)', new.estado
      using errcode = '42501';
  end if;

  return new;
end;
$function$;

create or replace function public.promosapp_normalize(value text)
returns text
language sql
immutable
parallel safe
as $function$
  select translate(
    lower(coalesce(value, '')),
    'áàäâãéèëêíìïîóòöôõúùüûñç',
    'aaaaaeeeeiiiiooooouuuunc'
  );
$function$;

insert into public.categoria (nombre)
values
  ('Gastronomía'),
  ('Ropa'),
  ('Belleza'),
  ('Salud'),
  ('Entretenimiento'),
  ('Hogar'),
  ('Servicios'),
  ('Bares'),
  ('Eventos'),
  ('Heladerías')
on conflict (nombre) do nothing;

insert into public.oferta (nombre)
values
  ('2x1'),
  ('3x2'),
  ('10% OFF'),
  ('20% OFF'),
  ('30% OFF'),
  ('50% OFF')
on conflict (nombre) do nothing;

with pais_arg as (
  insert into public.pais (nombre)
  values ('Argentina')
  on conflict (nombre) do update set nombre = excluded.nombre
  returning id
),
provincias(nombre) as (
  values
    ('Buenos Aires'),
    ('Ciudad Autónoma de Buenos Aires'),
    ('Córdoba'),
    ('Santa Fe'),
    ('Mendoza'),
    ('Tucumán'),
    ('Entre Ríos'),
    ('Neuquén'),
    ('Río Negro'),
    ('Salta')
),
upsert_provincias as (
  insert into public.provincia (id_pais, nombre)
  select pais_arg.id, provincias.nombre
  from pais_arg, provincias
  on conflict (id_pais, nombre) do update set nombre = excluded.nombre
  returning id, nombre
),
ciudades(provincia, ciudad) as (
  values
    ('Ciudad Autónoma de Buenos Aires', 'Buenos Aires'),
    ('Ciudad Autónoma de Buenos Aires', 'Ciudad Autónoma de Buenos Aires'),
    ('Buenos Aires', 'Tandil'),
    ('Buenos Aires', 'La Plata'),
    ('Buenos Aires', 'Mar del Plata'),
    ('Buenos Aires', 'Bahía Blanca'),
    ('Buenos Aires', 'Pilar'),
    ('Buenos Aires', 'San Isidro'),
    ('Buenos Aires', 'Vicente López'),
    ('Buenos Aires', 'Tigre'),
    ('Buenos Aires', 'Quilmes'),
    ('Buenos Aires', 'Lomas de Zamora'),
    ('Buenos Aires', 'Morón'),
    ('Córdoba', 'Córdoba'),
    ('Córdoba', 'Villa Carlos Paz'),
    ('Córdoba', 'Río Cuarto'),
    ('Santa Fe', 'Rosario'),
    ('Santa Fe', 'Santa Fe'),
    ('Mendoza', 'Mendoza'),
    ('Mendoza', 'Godoy Cruz'),
    ('Tucumán', 'San Miguel de Tucumán'),
    ('Entre Ríos', 'Paraná'),
    ('Neuquén', 'Neuquén'),
    ('Río Negro', 'San Carlos de Bariloche'),
    ('Salta', 'Salta')
)
insert into public.ciudad (id_provincia, nombre)
select upsert_provincias.id, ciudades.ciudad
from ciudades
join upsert_provincias on upsert_provincias.nombre = ciudades.provincia
on conflict (id_provincia, nombre) do nothing;

create or replace function public.listar_ciudades(
  p_q text default null,
  p_limite integer default 20
)
returns table (
  id uuid,
  nombre text,
  provincia text,
  pais text
)
language sql
stable
security invoker
as $function$
  select
    c.id,
    c.nombre,
    pr.nombre as provincia,
    pa.nombre as pais
  from public.ciudad c
  join public.provincia pr on pr.id = c.id_provincia
  join public.pais pa on pa.id = pr.id_pais
  where p_q is null
     or public.promosapp_normalize(c.nombre) like '%' || public.promosapp_normalize(p_q) || '%'
     or public.promosapp_normalize(pr.nombre) like '%' || public.promosapp_normalize(p_q) || '%'
  order by c.nombre, pr.nombre
  limit greatest(1, least(coalesce(p_limite, 20), 50));
$function$;

create or replace function public.registrar_comercio(
  p_nombre text,
  p_descripcion text default null,
  p_id_ciudad uuid default null,
  p_calle text default null,
  p_nro text default null,
  p_codigo_postal text default null,
  p_lat double precision default null,
  p_lon double precision default null,
  p_online boolean default false
)
returns table (
  id uuid,
  nombre text
)
language plpgsql
security definer
set search_path = ''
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
    id_direccion,
    online
  )
  values (
    v_user_id,
    trim(p_nombre),
    nullif(trim(coalesce(p_descripcion, '')), ''),
    v_direccion_id,
    coalesce(p_online, false)
  )
  returning comercio.id into v_comercio_id;

  return query
  select c.id, c.nombre
  from public.comercio c
  where c.id = v_comercio_id;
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
  where p.estado = 'ACTIVE'::public.promo_estado
    and pp.estado = 'ACTIVE'::public.publicacion_estado
    and pp.inicio <= now()
    and pp.fin > now()
    and (
      p_ciudad is null
      or public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(p_ciudad)
    );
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
  distance_m double precision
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
    distance_m
  from exclusive_rows
  union all
  select section, id, title, image_url, original_price, promo_price, is_gold, seller, distance_m
  from featured_rows
  union all
  select section, id, title, image_url, original_price, promo_price, is_gold, seller, distance_m
  from nearby_rows
  union all
  select section, id, title, image_url, original_price, promo_price, is_gold, seller, distance_m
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
  distance_m double precision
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
    b.distance_m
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
  distance_m double precision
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
    b.distance_m
  from public.promosapp_card_base(null, user_lat, user_lon) b
  where b.distance_m is not null
    and b.distance_m <= greatest(100, coalesce(radius_m, 5000))
  order by b.distance_m asc
  limit greatest(1, least(coalesce(max_results, 12), 50));
$function$;

create or replace function public.map_promos(target_city text)
returns table (
  promo_id uuid,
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
    p.id as promo_id,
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
    and public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(target_city)
  group by p.id, p.nombre, p.precio, c.id, c.nombre, d.localizacion
  order by c.nombre, p.nombre;
$function$;

revoke all on table
  public.adicional,
  public.categoria,
  public.ciudad,
  public.comercio,
  public.comercio_contacto,
  public.comercio_horario,
  public.credito,
  public.cupo_promocion_dia,
  public.direccion,
  public.favorito,
  public.oferta,
  public.orden,
  public.orden_item,
  public.pago,
  public.pais,
  public.plan,
  public.plan_publicacion,
  public.promo,
  public.promo_imagen,
  public.promo_publicacion,
  public.provincia,
  public.suscripcion,
  public.usuario
from anon, authenticated;

grant select on table
  public.adicional,
  public.categoria,
  public.ciudad,
  public.comercio,
  public.comercio_contacto,
  public.comercio_horario,
  public.cupo_promocion_dia,
  public.direccion,
  public.oferta,
  public.pais,
  public.plan,
  public.plan_publicacion,
  public.promo,
  public.promo_imagen,
  public.promo_publicacion,
  public.provincia
to anon, authenticated;

grant select on table
  public.credito,
  public.favorito,
  public.orden,
  public.orden_item,
  public.pago,
  public.suscripcion,
  public.usuario
to authenticated;

grant insert (id, nombre, apellido, dni, mail, telefono, current_location, current_city_id)
  on table public.usuario to authenticated;

grant update (nombre, apellido, dni, telefono, current_location, current_city_id)
  on table public.usuario to authenticated;

grant insert, update, delete on table
  public.comercio,
  public.comercio_contacto,
  public.comercio_horario,
  public.direccion,
  public.promo,
  public.promo_imagen
to authenticated;

grant insert, delete on table public.favorito to authenticated;

grant execute on function public.listar_ciudades(text, integer) to anon, authenticated;
grant execute on function public.listar_promos_home(text, double precision, double precision, integer, integer) to anon, authenticated;
grant execute on function public.buscar_promos(text, text, uuid, integer) to anon, authenticated;
grant execute on function public.nearby_promos(double precision, double precision, integer, integer) to anon, authenticated;
grant execute on function public.map_promos(text) to anon, authenticated;
grant execute on function public.consultar_cupos_publicacion(timestamptz, timestamptz) to anon, authenticated;

revoke all on function public.registrar_comercio(text, text, uuid, text, text, text, double precision, double precision, boolean)
  from public, anon;
grant execute on function public.registrar_comercio(text, text, uuid, text, text, text, double precision, double precision, boolean)
  to authenticated;

revoke all on function public.reservar_cupos_publicacion(uuid) from public, anon, authenticated;
revoke all on function public.liberar_cupos_publicacion(uuid) from public, anon, authenticated;
grant execute on function public.reservar_cupos_publicacion(uuid) to service_role;
grant execute on function public.liberar_cupos_publicacion(uuid) to service_role;
