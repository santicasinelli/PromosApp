-- `exclusiva` en la card.
--
-- `promosapp_card_base` ya trae la columna (la usa la sección "exclusive" de
-- la Home), pero los tres RPCs que alimentan las cards la descartaban al
-- proyectar el `select`. El front la necesita para pintar el logo de
-- exclusiva encima de la foto (public/logoexclusiva.webp), y no daba lo mismo
-- deducirlo de la sección: la misma promo aparece también en "todas", en
-- búsqueda, en favoritos y en el perfil del comercio.
--
-- CREATE OR REPLACE no puede cambiar el return type, así que hay que dropear
-- y recrear las tres funciones.
drop function if exists public.listar_promos_home(text, double precision, double precision, integer, integer, text);
drop function if exists public.buscar_promos(text, text, uuid, integer, text, double precision, double precision, integer);
drop function if exists public.nearby_promos(double precision, double precision, integer, integer, text);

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
  exclusiva boolean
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
    c.exclusiva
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
  description text,
  exclusiva boolean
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
    b.exclusiva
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
  description text,
  exclusiva boolean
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
    b.exclusiva
  from public.promosapp_card_base(null, user_lat, user_lon) b
  where b.distance_m is not null
    and b.distance_m <= greatest(100, coalesce(radius_m, 5000))
    and public.promosapp_promo_cumple_filtro(
      b.filtros, p_filtro, b.distance_m, b.created_at, b.vence, radius_m
    )
  order by b.distance_m asc
  limit greatest(1, least(coalesce(max_results, 12), 50));
$function$;

grant execute on function public.listar_promos_home(text, double precision, double precision, integer, integer, text) to anon, authenticated;
grant execute on function public.buscar_promos(text, text, uuid, integer, text, double precision, double precision, integer) to anon, authenticated;
grant execute on function public.nearby_promos(double precision, double precision, integer, integer, text) to anon, authenticated;
