-- `cuenta_eliminada` ahora también guarda el tipo del usuario (C/V/A) para
-- poder distinguir qué rol tenía la cuenta eliminada.

alter table public.cuenta_eliminada
  add column if not exists tipo public.usuario_tipo;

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

  -- Conservamos gmail + nombre + tipo como señal de cuenta borrada.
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