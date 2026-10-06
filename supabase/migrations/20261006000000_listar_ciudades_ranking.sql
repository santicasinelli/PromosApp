-- Rankeado de las sugerencias del autocomplete de ciudades.
--
-- El catálogo completo de ciudades de la República Argentina se carga con
-- `node scripts/seed-ciudades.mjs` desde `supabase/seeds/ciudades_argentina.csv`
-- (datos oficiales de la API Georef de datos.gob.ar). Antes de eso había
-- 25 ciudades en 10 provincias; ahora hay 3867 en las 24 provincias.
--
-- Con ese volumen el orden viejo (`order by c.nombre`) dejaba de servir:
-- buscar "Córdoba" traía 20 ciudades de la provincia de Córdoba ordenadas
-- alfabéticamente y la ciudad "Córdoba" ni aparecía. Ahora se rankea por
-- coincidencia exacta, después por prefijo, y recién después el resto.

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
  with q as (
    select public.promosapp_normalize(p_q) as texto
  )
  select
    c.id,
    c.nombre,
    pr.nombre as provincia,
    pa.nombre as pais
  from public.ciudad c
  join public.provincia pr on pr.id = c.id_provincia
  join public.pais pa on pa.id = pr.id_pais
  cross join q
  where p_q is null
     or public.promosapp_normalize(c.nombre) like '%' || q.texto || '%'
     or public.promosapp_normalize(pr.nombre) like '%' || q.texto || '%'
  order by
    case
      when p_q is null then 2
      when public.promosapp_normalize(c.nombre) = q.texto then 0
      when public.promosapp_normalize(c.nombre) like q.texto || '%' then 1
      else 2
    end,
    c.nombre,
    pr.nombre
  limit greatest(1, least(coalesce(p_limite, 20), 50));
$function$;

grant execute on function public.listar_ciudades(text, integer) to anon, authenticated;
