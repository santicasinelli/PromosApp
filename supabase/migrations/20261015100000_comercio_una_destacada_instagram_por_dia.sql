-- Un comercio no puede tener 2 promos destacadas en Inicio el mismo día, ni 2
-- promos para publicar en Instagram el mismo día.
--
-- Hasta acá `promosapp_cupos_publicacion` solo validaba los cupos GLOBALES
-- diarios (10 destacadas / 10 Instagram por fecha), no un tope por comercio.
-- Por eso un mismo comercio podía publicar 3 destacadas el mismo día.
--
-- Se agrega la validación dentro del mismo loop que ya recorre las fechas de la
-- publicación: después de tomar el `for update` sobre `cupo_promocion_dia` (que
-- serializa las altas de una misma fecha), se rechaza la fila si OTRA promo del
-- mismo comercio ya está activa ese día en el mismo adicional. Se excluye la
-- propia promo (`pp.id_promo <> new.id_promo`) para poder reescribir la misma
-- publicación sin chocar consigo misma.
--
-- Es retroactivo solo para escrituras nuevas: las publicaciones que ya violaban
-- la regla quedan como están (si se las tocara con un UPDATE que las deje
-- activas, pasarán a fallar; el único UPDATE que las toca las pasa a FINISHED,
-- que no dispara esta validación).

create or replace function public.promosapp_cupos_publicacion()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_destacar_dias date[];
  v_instagram_dias date[];
  v_old_destacar_dias date[];
  v_old_instagram_dias date[];
  v_fecha date;
  v_row public.cupo_promocion_dia%rowtype;
  v_has_d boolean;
  v_has_i boolean;
  v_comercio uuid;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    if old.estado in ('ACTIVE', 'CONFIRMED') then
      v_old_destacar_dias := case
        when old.destacar then
          case when cardinality(old.destacar_fechas) > 0 then old.destacar_fechas else old.fechas end
        else '{}'::date[] end;
      v_old_instagram_dias := case
        when old.publicar_instagram then
          case when cardinality(old.instagram_fechas) > 0 then old.instagram_fechas else old.fechas end
        else '{}'::date[] end;

      foreach v_fecha in array (
        select coalesce(array_agg(distinct d), '{}'::date[])
        from unnest(v_old_destacar_dias || v_old_instagram_dias) d
      ) loop
        update public.cupo_promocion_dia
          set destacadas_usadas = greatest(destacadas_usadas - case when v_fecha = any(v_old_destacar_dias) then 1 else 0 end, 0),
              instagram_usadas  = greatest(instagram_usadas  - case when v_fecha = any(v_old_instagram_dias) then 1 else 0 end, 0)
        where fecha = v_fecha;
      end loop;
    end if;
  end if;

  if tg_op = 'DELETE' then
    return null;
  end if;

  if new.estado in ('ACTIVE', 'CONFIRMED') then
    v_destacar_dias := case
      when new.destacar then
        case when cardinality(new.destacar_fechas) > 0 then new.destacar_fechas else new.fechas end
      else '{}'::date[] end;
    v_instagram_dias := case
      when new.publicar_instagram then
        case when cardinality(new.instagram_fechas) > 0 then new.instagram_fechas else new.fechas end
      else '{}'::date[] end;

    -- Comercio dueño de la promo que se está publicando.
    select p.id_comercio into v_comercio
    from public.promo p
    where p.id = new.id_promo;

    foreach v_fecha in array (
      select coalesce(array_agg(distinct d), '{}'::date[])
      from unnest(v_destacar_dias || v_instagram_dias) d
    ) loop
      v_has_d := v_fecha = any(v_destacar_dias);
      v_has_i := v_fecha = any(v_instagram_dias);

      insert into public.cupo_promocion_dia (fecha, destacadas_totales, destacadas_usadas, instagram_totales, instagram_usadas)
      values (v_fecha, 10, 0, 10, 0)
      on conflict (fecha) do nothing;

      select * into v_row from public.cupo_promocion_dia where fecha = v_fecha for update;

      if v_has_d and v_row.destacadas_usadas >= v_row.destacadas_totales then
        raise exception 'No hay cupo de destacadas para %', v_fecha using errcode = 'check_violation';
      end if;

      if v_has_i and v_row.instagram_usadas >= v_row.instagram_totales then
        raise exception 'No hay cupo de Instagram para %', v_fecha using errcode = 'check_violation';
      end if;

      -- Tope por comercio: una sola destacada en Inicio y una sola para
      -- Instagram por día. El `for update` de arriba serializa las altas de la
      -- misma fecha, así que dos altas simultáneas del mismo comercio no se
      -- cuelan.
      if v_comercio is not null and v_has_d and exists (
        select 1
        from public.promo_publicacion pp
        join public.promo p2 on p2.id = pp.id_promo
        where p2.id_comercio = v_comercio
          and pp.id_promo <> new.id_promo
          and pp.estado in ('ACTIVE', 'CONFIRMED')
          and pp.destacar
          and v_fecha = any(case when cardinality(pp.destacar_fechas) > 0 then pp.destacar_fechas else pp.fechas end)
      ) then
        raise exception 'Este comercio ya tiene una promo destacada en Inicio el %', v_fecha
          using errcode = 'check_violation';
      end if;

      if v_comercio is not null and v_has_i and exists (
        select 1
        from public.promo_publicacion pp
        join public.promo p2 on p2.id = pp.id_promo
        where p2.id_comercio = v_comercio
          and pp.id_promo <> new.id_promo
          and pp.estado in ('ACTIVE', 'CONFIRMED')
          and pp.publicar_instagram
          and v_fecha = any(case when cardinality(pp.instagram_fechas) > 0 then pp.instagram_fechas else pp.fechas end)
      ) then
        raise exception 'Este comercio ya tiene una promo para Instagram el %', v_fecha
          using errcode = 'check_violation';
      end if;

      update public.cupo_promocion_dia
        set destacadas_usadas = destacadas_usadas + case when v_has_d then 1 else 0 end,
            instagram_usadas  = instagram_usadas  + case when v_has_i then 1 else 0 end
      where fecha = v_fecha;
    end loop;
  end if;

  return null;
end;
$function$;
