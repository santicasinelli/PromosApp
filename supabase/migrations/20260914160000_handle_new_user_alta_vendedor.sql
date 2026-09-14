-- Alta de vendedor completa al registrarse.
--
-- Con la confirmación por email activa, `supabase.auth.signUp()` no devuelve
-- sesión en el cliente: `registrar_comercio` (que depende de `auth.uid()`)
-- nunca llegaba a correrse y el usuario quedaba con tipo='C' sin fila en
-- `comercio`. Para que el alta funcione igual, el formulario manda en el
-- user_metadata del signUp `es_vendedor=true` junto con comercio_nombre,
-- comercio_id_ciudad, comercio_calle, comercio_nro, comercio_lat y
-- comercio_lon. Este trigger (SECURITY DEFINER, corre como el dueño de la
-- función) crea la `direccion`, el `comercio` y marca tipo='V' dentro de la
-- misma transacción en la que se crea el auth user.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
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
  -- 1) Si el alta vino de nuestro propio formulario (email/password), mandamos
  --    nombre/apellido explícitos en options.data.
  v_nombre := nullif(trim(new.raw_user_meta_data ->> 'nombre'), '');
  v_apellido := nullif(trim(new.raw_user_meta_data ->> 'apellido'), '');

  -- 2) Si vino de Google, suele traer given_name/family_name.
  if v_nombre is null then
    v_nombre := nullif(trim(new.raw_user_meta_data ->> 'given_name'), '');
    v_apellido := coalesce(v_apellido, nullif(trim(new.raw_user_meta_data ->> 'family_name'), ''));
  end if;

  -- 3) Si no hay nada de lo anterior, partimos full_name/name.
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

  -- 4) Último fallback: usar la parte local del email. `usuario.nombre` y
  --    `usuario.apellido` son NOT NULL, así que apellido puede quedar ''.
  v_nombre := coalesce(v_nombre, nullif(split_part(new.email, '@', 1), ''), 'Usuario');
  v_apellido := coalesce(v_apellido, '');

  insert into public.usuario (id, nombre, apellido, mail)
  values (new.id, v_nombre, v_apellido, new.email)
  on conflict (id) do nothing;

  -- 5) Alta de vendedor: crear `direccion` + `comercio` y pasar a tipo 'V'.
  v_es_vendedor := coalesce((new.raw_user_meta_data ->> 'es_vendedor')::boolean, false);
  if v_es_vendedor then
    v_comercio_nombre := new.raw_user_meta_data ->> 'comercio_nombre';
    v_id_ciudad := nullif(trim(new.raw_user_meta_data ->> 'comercio_id_ciudad'), '')::uuid;
    v_calle := new.raw_user_meta_data ->> 'comercio_calle';
    v_nro := nullif(trim(new.raw_user_meta_data ->> 'comercio_nro'), '');
    v_lat := nullif(trim(new.raw_user_meta_data ->> 'comercio_lat'), '')::double precision;
    v_lon := nullif(trim(new.raw_user_meta_data ->> 'comercio_lon'), '')::double precision;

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

-- Idempotente: garantiza que el trigger exista aunque el entorno se arme solo
-- con esta migración.
do $$
begin
  if not exists (
    select 1
    from pg_trigger t
    where t.tgname = 'on_auth_user_created'
      and t.tgrelid = 'auth.users'::regclass
  ) then
    create trigger on_auth_user_created
      after insert on auth.users
      for each row
      execute function public.handle_new_user();
  end if;
end
$$;