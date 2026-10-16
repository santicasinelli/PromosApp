-- Dias de publicacion en hora argentina.
--
-- El vendedor elige los dias de la publicacion en un calendario y piensa en hora
-- argentina, pero la base corre en UTC. La ventana de la publicacion se guardaba
-- con medianoche UTC (`15/10 00:00Z -> 16/10 00:00Z`), o sea de 21:00 a 21:00
-- ART, y ademas la Home y el mapa filtraban con `current_date` (dia UTC).
--
-- Resultado: todos los dias a las 21:00 ART las promos de ese dia desaparecian
-- de la Home y del mapa (a esa hora la base ya esta en el dia siguiente),
-- incluidas las "Destacadas" que se habian pagado para ese dia.
--
-- Se arregla de los dos lados:
--   * las funciones de lectura y el job de expiracion comparan contra el dia
--     argentino (`promosapp_hoy()`, de 20261015300000_promo_filtro_hoy);
--   * `inicio` / `fin` se guardan con offset -03:00 (ver `ventanaPublicacion` en
--     src/lib/promos.ts) y abajo se corren 3 horas las publicaciones que ya
--     existian, para que las promos de hoy sigan visibles hasta que termine el
--     dia argentino.
--
-- Argentina no tiene horario de verano: UTC-3 todo el anio.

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
    and public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(target_city)
    and c.online = false
  group by p.id, p.nombre, p.precio, c.id, c.nombre, d.localizacion, cat.nombre
  order by c.nombre, p.nombre;
$function$;

create or replace function public.promosapp_refrescar_filtros_relativos()
returns void
language plpgsql
security definer
set search_path to ''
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
    and public.promosapp_hoy() = any (pp.fechas)
  on conflict do nothing;
end;
$function$;

create or replace function public.finalizar_promos_expiradas()
returns integer
language plpgsql
security definer
set search_path to 'public'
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
      and (select max(d) from unnest(pp.fechas) d) < public.promosapp_hoy()
  loop
    update public.promo_publicacion
    set estado = 'FINISHED'::public.publicacion_estado
    where id = v_row.pub_id;

    -- Only set promo to FINISHED if no other active publications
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

-- Publicaciones creadas antes del arreglo: la ventana quedo con medianoche UTC
-- (21:00 ART). Se corre a medianoche argentina. Solo toca las que todavia
-- tienen la hora vieja, asi que repetir el update no cambia nada.
update public.promo_publicacion
set inicio = inicio + interval '3 hours',
    fin = fin + interval '3 hours'
where inicio::time = '00:00:00'::time
  and fin::time = '00:00:00'::time;
