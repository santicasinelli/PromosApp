-- Alta de vendedor con metadata desde Auth: la dirección creada se enlaza en
-- comercio_direccion.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_nombre text;
  v_apellido text;
  v_full_name text;
  v_es_vendedor boolean;
  v_comercio_nombre text;
  v_id_ciudad uuid;
  v_calle text;
  v_nro text;
  v_lat double precision;
  v_lon double precision;
  v_direccion_id uuid;
  v_comercio_id uuid;
begin
  v_nombre := nullif(trim(new.raw_user_meta_data ->> 'nombre'), '');
  v_apellido := nullif(trim(new.raw_user_meta_data ->> 'apellido'), '');

  if v_nombre is null then
    v_nombre := nullif(trim(new.raw_user_meta_data ->> 'given_name'), '');
    v_apellido := coalesce(v_apellido, nullif(trim(new.raw_user_meta_data ->> 'family_name'), ''));
  end if;

  if v_nombre is null then
    v_full_name := coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), '')
    );
    if v_full_name is not null then
      v_nombre := split_part(v_full_name, ' ', 1);
      v_apellido := coalesce(v_apellido, nullif(trim(substr(v_full_name, length(v_nombre) + 1)), ''));
    end if;
  end if;

  v_nombre := coalesce(v_nombre, nullif(split_part(new.email, '@', 1), ''), 'Usuario');
  v_apellido := coalesce(v_apellido, '');

  insert into public.usuario (id, nombre, apellido, mail)
  values (new.id, v_nombre, v_apellido, new.email)
  on conflict (id) do nothing;

  v_es_vendedor := coalesce((new.raw_user_meta_data ->> 'es_vendedor')::boolean, false);
  if v_es_vendedor then
    v_comercio_nombre := new.raw_user_meta_data ->> 'comercio_nombre';
    v_id_ciudad := nullif(trim(new.raw_user_meta_data ->> 'comercio_id_ciudad'), '')::uuid;
    v_calle := new.raw_user_meta_data ->> 'comercio_calle';
    v_nro := nullif(trim(new.raw_user_meta_data ->> 'comercio_nro'), '');
    v_lat := nullif(trim(new.raw_user_meta_data ->> 'comercio_lat'), '')::double precision;
    v_lon := nullif(trim(new.raw_user_meta_data ->> 'comercio_lon'), '')::double precision;

    if length(trim(coalesce(v_comercio_nombre, ''))) = 0
       and v_id_ciudad is null
       and length(trim(coalesce(v_calle, ''))) = 0
       and v_lat is null
       and v_lon is null
    then
      update public.usuario
      set tipo = 'V'::public.usuario_tipo
      where usuario.id = new.id
        and usuario.tipo <> 'A'::public.usuario_tipo;

      return new;
    end if;

    if length(trim(coalesce(v_comercio_nombre, ''))) = 0
       or v_id_ciudad is null
       or v_lat is null or v_lon is null
       or length(trim(coalesce(v_calle, ''))) = 0
       or not exists (select 1 from public.ciudad ci where ci.id = v_id_ciudad)
    then
      raise exception 'Faltan datos del comercio para el alta de vendedor';
    end if;

    insert into public.direccion (
      id_ciudad,
      localizacion,
      codigo_postal,
      calle,
      nro
    )
    values (
      v_id_ciudad,
      public.st_setsrid(public.st_makepoint(v_lon, v_lat), 4326)::public.geography,
      null,
      trim(v_calle),
      v_nro
    )
    returning direccion.id into v_direccion_id;

    update public.usuario
    set tipo = 'V'::public.usuario_tipo
    where usuario.id = new.id
      and usuario.tipo <> 'A'::public.usuario_tipo;

    insert into public.comercio (
      id_vendedor,
      nombre,
      descripcion,
      online
    )
    values (
      new.id,
      trim(v_comercio_nombre),
      null,
      false
    )
    returning comercio.id into v_comercio_id;

    insert into public.comercio_direccion (id_comercio, id_direccion, es_principal, orden)
    values (v_comercio_id, v_direccion_id, true, 0);
  end if;

  return new;
end;
$function$;

-- Eliminación de cuenta: juntar todas las direcciones enlazadas y borrarlas
-- después de eliminar los comercios (que cascadean comercio_direccion).
create or replace function public.eliminar_mi_cuenta(p_usuario uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_mail text;
  v_nombre text;
  v_apellido text;
  v_tipo public.usuario_tipo;
  v_comercios uuid[];
  v_promos uuid[];
  v_orden_items uuid[];
  v_ordenes uuid[];
  v_suscripciones uuid[];
  v_direcciones uuid[];
begin
  select mail, nombre, apellido, tipo
    into v_mail, v_nombre, v_apellido, v_tipo
    from public.usuario
   where id = p_usuario;

  if not found then
    return;
  end if;

  insert into public.cuenta_eliminada (mail, nombre, apellido, tipo)
  values (v_mail, v_nombre, v_apellido, v_tipo)
  on conflict (mail) do update
    set nombre = excluded.nombre,
        apellido = excluded.apellido,
        tipo = excluded.tipo,
        borrado_en = now();

  select coalesce(array_agg(id), '{}'::uuid[]) into v_comercios
    from public.comercio
   where id_vendedor = p_usuario;

  if array_length(v_comercios, 1) > 0 then
    select coalesce(array_agg(id), '{}'::uuid[]) into v_promos
      from public.promo
     where id_comercio = any(v_comercios);

    select coalesce(array_agg(distinct cd.id_direccion), '{}'::uuid[]) into v_direcciones
      from public.comercio_direccion cd
     where cd.id_comercio = any(v_comercios);
  else
    v_promos := '{}'::uuid[];
    v_direcciones := '{}'::uuid[];
  end if;

  select coalesce(array_agg(id), '{}'::uuid[]) into v_ordenes
    from public.orden
   where id_vendedor = p_usuario;

  select coalesce(array_agg(id), '{}'::uuid[]) into v_suscripciones
    from public.suscripcion
   where id_vendedor = p_usuario;

  select coalesce(array_agg(id), '{}'::uuid[]) into v_orden_items
    from public.orden_item
   where id_promo = any(v_promos);

  delete from public.favorito where id_usuario = p_usuario;
  delete from public.favorito where id_promo = any(v_promos);

  delete from public.promo_publicacion pp
   where pp.id_promo = any(v_promos)
      or pp.id_suscripcion = any(v_suscripciones)
      or pp.id_orden_item = any(v_orden_items)
      or pp.id_orden_item in (
          select oi.id from public.orden_item oi
           where oi.id_orden = any(v_ordenes)
      );

  delete from public.orden_item where id_promo = any(v_promos);

  delete from public.promo_imagen where id_promo = any(v_promos);
  delete from public.promo_filtro where id_promo = any(v_promos);
  delete from public.promo where id_comercio = any(v_comercios);

  delete from public.pago where id_orden = any(v_ordenes);
  delete from public.orden_item where id_orden = any(v_ordenes);
  delete from public.orden where id = any(v_ordenes);

  delete from public.credito where id_vendedor = p_usuario;
  delete from public.suscripcion where id_vendedor = p_usuario;

  delete from public.comercio_contacto where id_comercio = any(v_comercios);
  delete from public.comercio_horario where id_comercio = any(v_comercios);
  delete from public.comercio where id_vendedor = p_usuario;
  delete from public.direccion where id = any(v_direcciones);

  delete from public.usuario where id = p_usuario;
end;
$function$;
