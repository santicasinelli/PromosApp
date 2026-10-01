-- Eliminar la propia cuenta: borra todo lo relacionado al usuario pero
-- conserva email y nombre como "señal" de que la cuenta fue borrada.
--
-- GoTrue no tiene "delete my account" server-side; además `usuario.id`
-- referencia `auth.users.id`, así que la fila no puede quedar sin su auth
-- user. Por eso el borrado transaccional ocurre en una función SECURITY
-- DEFINER (owner) llamada con el service role, y el auth user lo borra luego
-- el endpoint con `admin.deleteUser`.

-- 1) Archivo de cuentas eliminadas: email + nombre/apellido conservados y un
-- marcador (borrado_en) que identifica a la cuenta como eliminada.
create table if not exists public.cuenta_eliminada (
  mail       text not null primary key,
  nombre     text not null,
  apellido   text not null default '',
  borrado_en timestamptz not null default now()
);

alter table public.cuenta_eliminada enable row level security;

-- Sin policies: solo el service role / la función (definer) pueden escribir.
-- Ni anon ni authenticated pueden leer el registro.

-- 2) Borrado transaccional de todos los datos del usuario.
create or replace function public.eliminar_mi_cuenta(p_usuario uuid)
returns void
language plpgsql
security definer
set search_path = ''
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

  -- Conservamos gmail + nombre como señal de cuenta borrada.
  insert into public.cuenta_eliminada (mail, nombre, apellido)
  values (v_mail, v_nombre, v_apellido)
  on conflict (mail) do update
    set nombre = excluded.nombre,
        apellido = excluded.apellido,
        borrado_en = now();

  select coalesce(array_agg(id), '{}'::uuid[]) into v_comercios
    from public.comercio
   where id_vendedor = p_usuario;

  if array_length(v_comercios, 1) > 0 then
    select coalesce(array_agg(id), '{}'::uuid[]) into v_promos
      from public.promo
     where id_comercio = any(v_comercios);

    select coalesce(array_agg(id_direccion), '{}'::uuid[]) into v_direcciones
      from public.comercio
     where id_vendedor = p_usuario
       and id_direccion is not null;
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

  -- Favoritos del usuario y de sus promos.
  delete from public.favorito where id_usuario = p_usuario;
  delete from public.favorito where id_promo = any(v_promos);

  -- Publicaciones ligadas a promos del vendedor, sus suscripciones/ordenes o
  -- a orden_items de terceros que compraron sus promos.
  delete from public.promo_publicacion pp
   where pp.id_promo = any(v_promos)
      or pp.id_suscripcion = any(v_suscripciones)
      or pp.id_orden_item = any(v_orden_items)
      or pp.id_orden_item in (
          select oi.id from public.orden_item oi
           where oi.id_orden = any(v_ordenes)
      );

  -- Compras de terceros de promos del vendedor (deben caer con la promo).
  delete from public.orden_item where id_promo = any(v_promos);

  -- Promos del vendedor y sus hijos.
  delete from public.promo_imagen where id_promo = any(v_promos);
  delete from public.promo_filtro where id_promo = any(v_promos);
  delete from public.promo where id_comercio = any(v_comercios);

  -- Ordenes del usuario.
  delete from public.pago where id_orden = any(v_ordenes);
  delete from public.orden_item where id_orden = any(v_ordenes);
  delete from public.orden where id = any(v_ordenes);

  -- Creditos y suscripciones del usuario.
  delete from public.credito where id_vendedor = p_usuario;
  delete from public.suscripcion where id_vendedor = p_usuario;

  -- Comercio (contacto/horario) y luego comercio + direccion.
  delete from public.comercio_contacto where id_comercio = any(v_comercios);
  delete from public.comercio_horario where id_comercio = any(v_comercios);
  delete from public.comercio where id_vendedor = p_usuario;
  delete from public.direccion where id = any(v_direcciones);

  -- El usuario queda sin datos en la app.
  delete from public.usuario where id = p_usuario;
end;
$function$;

revoke all on function public.eliminar_mi_cuenta(uuid) from public;
revoke all on function public.eliminar_mi_cuenta(uuid) from anon;
revoke all on function public.eliminar_mi_cuenta(uuid) from authenticated;
grant execute on function public.eliminar_mi_cuenta(uuid) to service_role;