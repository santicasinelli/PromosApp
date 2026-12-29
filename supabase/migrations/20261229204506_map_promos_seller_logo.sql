-- `map_promos` ahora también devuelve el logo del comercio para dibujarlo en
-- el pin del mapa (en lugar del ícono de la categoría de la promo). La
-- categoría sigue siendo por promo (`p.id_categoria`): un comercio puede tener
-- promos de distintas categorías y cada fila trae la suya.
drop function if exists public.map_promos(text);

create or replace function public.map_promos(target_city text default null::text)
returns table (
  id uuid,
  title text,
  promo_price numeric,
  seller_id uuid,
  business_name text,
  lat double precision,
  lon double precision,
  categoria text,
  logo_path text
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
    c.logo_path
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
  group by p.id, p.nombre, p.precio, c.id, c.nombre, d.localizacion, cat.nombre, c.logo_path
  order by c.nombre, p.nombre;
$function$;

grant execute on function public.map_promos(text) to anon, authenticated;
