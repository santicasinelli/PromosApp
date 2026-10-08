-- La web de un comercio online es un dato del comercio, no un canal de contacto.
-- Antes se guardaba como comercio_contacto tipo WEBSITE (creado automáticamente).

alter table public.comercio
  add column if not exists web text;

comment on column public.comercio.web is 'Web de un comercio online (un dato del comercio; no es un canal de contacto).';

-- Backfill: mover los contactos WEBSITE existentes a comercio.web.
update public.comercio c
set web = s.valor
from (
  select distinct on (id_comercio) id_comercio, valor
  from public.comercio_contacto
  where tipo = 'WEBSITE'
    and valor is not null
    and btrim(valor) <> ''
  order by id_comercio, id
) s
where c.id = s.id_comercio;

-- Ya no se crean contactos WEBSITE automáticamente; eliminar los existentes.
delete from public.comercio_contacto
where tipo = 'WEBSITE';

-- Invariante: un comercio online tiene web.
alter table public.comercio
  add constraint comercio_online_tiene_web
  check (not online or web is not null);

-- registrar_comercio ahora recibe (y guarda) la web del comercio.
create or replace function public.registrar_comercio(
  p_nombre text,
  p_descripcion text default null,
  p_id_ciudad uuid default null,
  p_calle text default null,
  p_nro text default null,
  p_codigo_postal text default null,
  p_lat double precision default null,
  p_lon double precision default null,
  p_online boolean default false,
  p_web text default null
)
returns table(id uuid, nombre text)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_direccion_id uuid;
  v_comercio_id uuid;
begin
  if v_user_id is null then
    raise exception 'No autenticado' using errcode = '42501';
  end if;

  if not exists (select 1 from public.usuario u where u.id = v_user_id) then
    raise exception 'El perfil de usuario no existe para %', v_user_id;
  end if;

  if length(trim(coalesce(p_nombre, ''))) = 0 then
    raise exception 'El nombre del comercio es obligatorio';
  end if;

  update public.usuario
  set tipo = 'V'::public.usuario_tipo
  where usuario.id = v_user_id
    and usuario.tipo <> 'A'::public.usuario_tipo;

  if coalesce(p_online, false) and length(trim(coalesce(p_web, ''))) = 0 then
    raise exception 'La web es obligatoria para comercios online';
  end if;

  if coalesce(p_online, false) then
    v_direccion_id := null;
  else
    if p_id_ciudad is null or p_lat is null or p_lon is null or length(trim(coalesce(p_calle, ''))) = 0 then
      raise exception 'La ciudad, calle y coordenadas son obligatorias para comercios fisicos';
    end if;

    insert into public.direccion (
      id_ciudad,
      localizacion,
      codigo_postal,
      calle,
      nro
    )
    values (
      p_id_ciudad,
      public.st_setsrid(public.st_makepoint(p_lon, p_lat), 4326)::public.geography,
      nullif(trim(coalesce(p_codigo_postal, '')), ''),
      trim(p_calle),
      nullif(trim(coalesce(p_nro, '')), '')
    )
    returning direccion.id into v_direccion_id;
  end if;

  insert into public.comercio (
    id_vendedor,
    nombre,
    descripcion,
    id_direccion,
    online,
    web
  )
  values (
    v_user_id,
    trim(p_nombre),
    nullif(trim(coalesce(p_descripcion, '')), ''),
    v_direccion_id,
    coalesce(p_online, false),
    case when coalesce(p_online, false)
      then nullif(trim(p_web), '')
      else null
    end
  )
  returning comercio.id into v_comercio_id;

  return query
  select c.id, c.nombre
  from public.comercio c
  where c.id = v_comercio_id;
end;
$function$;