-- Se elimina el tope GLOBAL diario de Instagram (10 promos por día, el mismo
-- número que usaba "Destacar en Inicio"). El adicional "Publicar en Instagram"
-- ya no se limita por cupo diario.
--
-- Lo que se mantiene:
--   * el tope global diario de "Destacar en Inicio" (10 por fecha),
--   * el tope por comercio: 1 destacada y 1 Instagram por comercio y fecha.
--
-- Tres cosas frenaban a Instagram y las tres se tocan acá:
--   1. el trigger de `promo_publicacion` (`promosapp_cupos_publicacion`),
--   2. la reserva del checkout pago (`reservar_cupos_publicacion`),
--   3. los check constraints de `cupo_promocion_dia`, que no dejaban que el
--      contador `instagram_usadas` pasara de `instagram_totales` (con el tope
--      borrado, el contador tiene que poder crecer).
--
-- Las columnas siguen existiendo y los contadores se siguen llevando (sirven de
-- estadística), solo que ya no frenan ninguna publicación.
-- `consultar_cupos_publicacion` queda intacta: la API de cupos dejó de usar su
-- `instagram_disponibles` (informa "sin tope").
--
-- Mismo nombre y firma en las funciones, así que el trigger sigue apuntando a
-- `promosapp_cupos_publicacion` y los grants existentes se conservan. Todo es
-- idempotente (se puede volver a correr).

alter table public.cupo_promocion_dia drop constraint if exists cupo_instagram_check;

-- `cupo_promocion_dia_check` era el check original (destacadas + Instagram): se
-- vuelve a crear solo con la parte de destacadas. El DDL de la tabla no vive en
-- este repo, por eso se recrea en vez de asumir qué constraints existen.
alter table public.cupo_promocion_dia drop constraint if exists cupo_promocion_dia_check;

alter table public.cupo_promocion_dia
  add constraint cupo_promocion_dia_check
  check (
    destacadas_totales >= 0
    and destacadas_usadas >= 0
    and destacadas_usadas <= destacadas_totales
  );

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
  if tg_op = 'UPDATE' or tg_op = 'DELETE' then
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

      -- Solo Destacar en Inicio tiene tope global diario.
      if v_has_d and v_row.destacadas_usadas >= v_row.destacadas_totales then
        raise exception 'No hay cupo de destacadas para %', v_fecha using errcode = 'check_violation';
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

create or replace function public.reservar_cupos_publicacion(p_id_publicacion uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
DECLARE
    v_inicio timestamptz;
    v_fin timestamptz;
    v_destacar boolean;
    v_instagram boolean;

    v_fecha date;

    v_destacadas_usadas integer;
    v_destacadas_totales integer;

BEGIN

    SELECT
        inicio,
        fin,
        destacar,
        publicar_instagram
    INTO
        v_inicio,
        v_fin,
        v_destacar,
        v_instagram
    FROM public.promo_publicacion
    WHERE id = p_id_publicacion;


    IF NOT FOUND THEN
        RAISE EXCEPTION
            'La publicación % no existe',
            p_id_publicacion;
    END IF;


    IF NOT v_destacar AND NOT v_instagram THEN
        RETURN true;
    END IF;


    v_fecha := (
        v_inicio
        AT TIME ZONE
            'America/Argentina/Buenos_Aires'
    )::date;


    WHILE v_fecha <
        (
            v_fin
            AT TIME ZONE
                'America/Argentina/Buenos_Aires'
        )::date
    LOOP

        -- Crear fila si no existe
        INSERT INTO public.cupo_promocion_dia (
            fecha
        )
        VALUES (
            v_fecha
        )
        ON CONFLICT (fecha)
        DO NOTHING;


        -- Bloquear la fila
        SELECT
            destacadas_usadas,
            destacadas_totales
        INTO
            v_destacadas_usadas,
            v_destacadas_totales
        FROM public.cupo_promocion_dia
        WHERE fecha = v_fecha
        FOR UPDATE;


        -- Comprobar destacadas (único adicional con tope global diario)
        IF v_destacar
           AND v_destacadas_usadas >= v_destacadas_totales
        THEN

            RAISE EXCEPTION
                'No hay cupo de destacadas para %',
                v_fecha;

        END IF;


        -- Reservar destacada
        IF v_destacar THEN

            UPDATE public.cupo_promocion_dia
            SET destacadas_usadas =
                destacadas_usadas + 1
            WHERE fecha = v_fecha;

        END IF;


        -- Reservar Instagram (sin tope global: solo se cuenta)
        IF v_instagram THEN

            UPDATE public.cupo_promocion_dia
            SET instagram_usadas =
                instagram_usadas + 1
            WHERE fecha = v_fecha;

        END IF;


        v_fecha := v_fecha + 1;

    END LOOP;


    RETURN true;

END;
$function$;
