-- Filtro "Hoy" (chip de la barra de filtros).
--
-- "Hoy" no es un filtro materializado: no hay una fila en `filtros` /
-- `promo_filtro` que lo represente, porque depende del día en que se mira y no
-- de la promo. Se resuelve contra los "días válidos" de cada promo:
--   * `dias_modo` null     -> vale todos los días, entra siempre.
--   * `semana` (ISO 1..7)  -> entra si hoy es uno de esos días.
--   * `fechas`             -> entra si hoy está entre esas fechas.
--
-- Por eso `buscar_promos` separa `hoy` del resto: los filtros materiales
-- (exclusivas, online, …) siguen pasando por `promosapp_promo_cumple_filtro`,
-- que para un slug desconocido daría false.
--
-- "Hoy" es el día en Argentina (UTC-3), no el del server (UTC): a las 22:00 de
-- un viernes sigue siendo viernes para el usuario.

create or replace function public.promosapp_hoy()
returns date
language sql
stable
as $function$
  select (now() at time zone 'America/Argentina/Buenos_Aires')::date;
$function$;

-- ¿La promo vale en `p_fecha`? Sin fecha, usa hoy. Un `dias_validos` null (o
-- con una forma desconocida) no oculta la promo.
create or replace function public.promosapp_dias_validos_incluyen(
  p_dias_validos jsonb,
  p_fecha date default null
)
returns boolean
language sql
stable
as $function$
  select
    p_dias_validos is null
    or case p_dias_validos->>'modo'
      when 'semana' then exists (
        select 1
        from jsonb_array_elements_text(p_dias_validos->'dias') as d(valor)
        where d.valor::int = extract(isodow from coalesce(p_fecha, public.promosapp_hoy()))::int
      )
      when 'fechas' then exists (
        select 1
        from jsonb_array_elements_text(p_dias_validos->'fechas') as d(valor)
        where d.valor::date = coalesce(p_fecha, public.promosapp_hoy())
      )
      else true
    end;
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
    -- Filtros materiales: la promo tiene que cumplir TODOS (menos "hoy", que se
    -- evalúa abajo porque no vive en el catálogo).
    and (
      p_filtros is null
      or not exists (
        select 1
        from unnest(p_filtros) f(slug)
        where public.promosapp_normalize(f.slug) <> 'hoy'
          and not public.promosapp_promo_cumple_filtro(
            b.filtros, f.slug, b.distance_m, b.created_at, b.vence, p_radius_m
          )
      )
    )
    -- "Hoy": solo las promos cuyo día válido incluya el día de hoy.
    and (
      not exists (
        select 1
        from unnest(coalesce(p_filtros, '{}'::text[])) f(slug)
        where public.promosapp_normalize(f.slug) = 'hoy'
      )
      or public.promosapp_dias_validos_incluyen(b.dias_validos)
    )
  order by b.created_at desc
  limit greatest(1, least(coalesce(p_limite, 40), 80));
$function$;

grant execute on function public.promosapp_hoy() to anon, authenticated;
grant execute on function public.promosapp_dias_validos_incluyen(jsonb, date) to anon, authenticated;
grant execute on function public.buscar_promos(text, text, uuid, integer, text[], double precision, double precision, integer) to anon, authenticated;
