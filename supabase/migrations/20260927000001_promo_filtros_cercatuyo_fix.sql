-- Corrección de promo_filtros.
--
-- El predicado de filtro pedía siempre la fila en promo_filtro antes de
-- evaluar la condición:
--
--   normalize(slug) = any(filtros) AND case slug ... end
--
-- Para los filtros materiales (exclusivas, enlocal, online, destacadas,
-- nuevas, vencepronto) eso está bien: la fila es la puerta de entrada y el
-- índice promo_filtro_filtro_promo_idx hace su trabajo.
--
-- Para "cercatuyo" está mal, y por diseño: ese filtro NO se materializa
-- nunca, porque depende de dónde esté mirando el usuario y no de la promo.
-- Con el AND la consulta devolvía 0 filas siempre, aunque la promo estuviera
-- a 0 metros (verificado: st_distance daba 0.0 y el RPC igual filtering 0).
--
-- El fix es sacar "cercatuyo" del AND: es puramente la condición de
-- distancia. Los otros filtros relative-in-time (nuevas, vencepronto) sí se
-- materializan por el refresh de pg_cron, así que para ellos la fila + la
-- revalidación temporal es exactamente lo que queremos.
create or replace function public.promosapp_promo_cumple_filtro(
  p_filtros text[],
  p_slug text,
  p_distance_m double precision,
  p_created_at timestamp with time zone,
  p_vence timestamp with time zone,
  p_radius_m integer default 5000
)
returns boolean
language sql
stable
as $function$
  select
    nullif(public.promosapp_normalize(p_slug), '') is null
    or case public.promosapp_normalize(p_slug)
      -- No se materializa: la distancia ES el filtro.
      when 'cercatuyo' then p_distance_m is not null
        and p_distance_m <= greatest(100, coalesce(p_radius_m, 5000))
      else public.promosapp_normalize(p_slug) = any (coalesce(p_filtros, '{}'::text[]))
        and case public.promosapp_normalize(p_slug)
          -- Filas refrescadas cada 30 min; acá se revalida contra now() para
          -- no devolver promos que quedaron viejas sin que corra el cron.
          when 'nuevas' then p_created_at >= now() - interval '7 days'
          when 'vencepronto' then p_vence is not null
            and p_vence <= now() + interval '48 hours'
          else true
        end
    end;
$function$;
