-- El registro ya no pide los datos del comercio: alcanza con tildar "Soy vendedor".
-- El comercio se crea después, en /seller/nuevo-comercio (alta) o se edita en el
-- wizard de /seller/onboarding.
--
-- Antes, `es_vendedor` sin metadata de comercio hacía fallar el signUp entero con
-- 'Faltan datos del comercio para el alta de vendedor'. Ahora esa combinación es
-- válida: el usuario queda tipo='V' y sin `comercio`, que es el estado en el que
-- ya quedaban los vendedores que se registraron por Google.
--
-- Si viene metadata de comercio pero incompleta, se sigue rechazando: es un error
-- real del cliente, no un alta diferida.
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

    -- Sin metadata de comercio: solo queda marcado como vendedor. El alta del
    -- comercio la hace `registrar_comercio` desde /seller/nuevo-comercio.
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

    -- Metadata parcial: error del cliente, no un alta diferida.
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
      id_direccion,
      online
    )
    values (
      new.id,
      trim(v_comercio_nombre),
      null,
      v_direccion_id,
      false
    );
  end if;

  return new;
end;
$function$;
