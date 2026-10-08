-- Los filtros se pueden combinar: `buscar_promos` pasa de un slug suelto a una
-- lista de slugs evaluada con AND. No se toca `promosapp_promo_cumple_filtro`:
-- sigue evaluando un solo slug y acá se exige que la promo cumpla todos los
-- seleccionados.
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
returns table(id uuid, title text, image_url text, original_price numeric, promo_price numeric, is_gold boolean, seller jsonb, distance_m double precision, offer_label text, description text, exclusiva boolean)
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
    b.exclusiva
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

-- La firma vieja (p_filtro text) quedó como overload ambigua con el mismo
-- nombre; se elimina para que el nombre solo represente la versión con lista.
drop function if exists public.buscar_promos(
  p_ciudad text, p_q text, p_categoria_id uuid, p_limite integer, p_filtro text,
  p_lat double precision, p_lon double precision, p_radius_m integer
);