-- Distancia desde la ubicación del usuario hasta la dirección más cercana de
-- cada promo. Se usa en /api/favorites para que las cards de Favoritas muestren
-- la distancia (igual que las de la Home) en vez de la ciudad del comercio.
create or replace function public.promosapp_distancias_promos(
  p_ids uuid[],
  p_lat double precision,
  p_lon double precision
)
returns table (id uuid, distance_m double precision)
language sql
stable
as $function$
  with user_point as (
    select case
      when p_lat is null or p_lon is null then null::geography
      else st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography
    end as geog
  )
  select
    p.id,
    min(st_distance(d.localizacion, up.geog)) as distance_m
  from public.promo p
  join public.comercio c on c.id = p.id_comercio
  join public.comercio_direccion cd on cd.id_comercio = c.id
  join public.direccion d on d.id = cd.id_direccion
  cross join user_point up
  where p.id = any(coalesce(p_ids, '{}'::uuid[]))
    and up.geog is not null
    and d.localizacion is not null
    and coalesce(c.online, false) = false
  group by p.id;
$function$;

grant execute on function public.promosapp_distancias_promos(uuid[], double precision, double precision) to anon, authenticated;
