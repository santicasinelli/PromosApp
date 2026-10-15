-- "Días válidos" de una promo (opcional).
--
-- Una promo puede valer solo algunos días:
--   * `semana`: se repite cada semana (ej. lunes a viernes). `dias_semana`
--     guarda días ISO (1 = lunes … 7 = domingo).
--   * `fechas`: fechas puntuales (ej. 20/10 y 25/10). `dias_fechas` guarda
--     las fechas.
-- Si `dias_modo` es null, la promo vale todos los días (default).
--
-- Se exponen a las cards (y por lo tanto al drawer) como un único jsonb
-- `dias_validos`, para no arrastrar tres columnas por todos los RPCs.
alter table public.promo
  add column if not exists dias_modo text,
  add column if not exists dias_semana smallint[],
  add column if not exists dias_fechas date[];

alter table public.promo drop constraint if exists promo_dias_modo_check;
alter table public.promo add constraint promo_dias_modo_check
  check (dias_modo is null or dias_modo in ('semana', 'fechas'));

-- `<@` (contenido por) evita la subconsulta, que no se permite en un check.
alter table public.promo drop constraint if exists promo_dias_semana_check;
alter table public.promo add constraint promo_dias_semana_check
  check (dias_semana is null or dias_semana <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]);

alter table public.promo drop constraint if exists promo_dias_coherentes_check;
alter table public.promo add constraint promo_dias_coherentes_check check (
  (dias_modo is null and dias_semana is null and dias_fechas is null)
  or (dias_modo = 'semana' and dias_fechas is null and coalesce(array_length(dias_semana, 1), 0) >= 1)
  or (dias_modo = 'fechas' and dias_semana is null and coalesce(array_length(dias_fechas, 1), 0) >= 1)
);

-- CREATE OR REPLACE no puede cambiar el return type: hay que dropear los RPCs
-- que dependen de `promosapp_card_base` antes de recrearlo con la columna nueva.
drop function if exists public.listar_promos_home(text, double precision, double precision, integer, integer, text);
drop function if exists public.buscar_promos(text, text, uuid, integer, text[], double precision, double precision, integer);
drop function if exists public.nearby_promos(double precision, double precision, integer, integer, text);
drop function if exists public.promosapp_card_base(text, double precision, double precision);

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
  vence timestamptz,
  dias_validos jsonb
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
  description text,
  exclusiva boolean,
  dias_validos jsonb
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
    c.description,
    c.exclusiva,
    c.dias_validos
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
  p_filtros text[] default null,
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
  description text,
  exclusiva boolean,
  dias_validos jsonb
)
language sql
stable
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
    b.description,
    b.exclusiva,
    b.dias_validos
  from public.promosapp_card_base(p_ciudad, p_lat, p_lon) b
  where (p_categoria_id is null or b.id_categoria = p_categoria_id)
    and (
      p_filtros is null
      or not exists (
        select 1
        from unnest(p_filtros) f(slug)
        where not public.promosapp_promo_cumple_filtro(
          b.filtros, f.slug, b.distance_m, b.created_at, b.vence, p_radius_m
        )
      )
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
  description text,
  exclusiva boolean,
  dias_validos jsonb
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
    b.description,
    b.exclusiva,
    b.dias_validos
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
grant execute on function public.buscar_promos(text, text, uuid, integer, text[], double precision, double precision, integer) to anon, authenticated;
grant execute on function public.nearby_promos(double precision, double precision, integer, integer, text) to anon, authenticated;
