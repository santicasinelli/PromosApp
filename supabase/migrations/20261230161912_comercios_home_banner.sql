-- Banner del comercio para las tarjetas de la Home, bucket de Storage para
-- subirlo y RPC que lista los comercios de la ciudad con su distancia.

alter table public.comercio add column if not exists banner_path text;

-- Bucket público para banners de comercios (los sube el vendedor desde el
-- onboarding, igual que el logo).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'comercio-banners',
  'comercio-banners',
  true,
  1048576,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "banners de comercios visibles" on storage.objects;
create policy "banners de comercios visibles"
  on storage.objects
  for select
  to public
  using (bucket_id = 'comercio-banners');

drop policy if exists "vendedores suben banners de comercios" on storage.objects;
create policy "vendedores suben banners de comercios"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'comercio-banners');

drop policy if exists "vendedores actualizan banners de comercios" on storage.objects;
create policy "vendedores actualizan banners de comercios"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'comercio-banners')
  with check (bucket_id = 'comercio-banners');

drop policy if exists "vendedores eliminan banners de comercios" on storage.objects;
create policy "vendedores eliminan banners de comercios"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'comercio-banners');

-- Backfill inicial: si un comercio todavía no tiene banner, usa la imagen de
-- su promo activa más reciente para que no quede afuera de la Home.
update public.comercio c
set banner_path = pick.path
from (
  select distinct on (p.id_comercio)
    p.id_comercio,
    pi.path
  from public.promo p
  join public.promo_imagen pi on pi.id_promo = p.id
  where p.estado in ('PUBLISHED'::public.promo_estado, 'ACTIVE'::public.promo_estado)
    and nullif(btrim(pi.path), '') is not null
  order by p.id_comercio, p.created_at desc, pi.orden asc
) pick
where pick.id_comercio = c.id
  and c.banner_path is null;

drop function if exists public.listar_comercios_home(text, double precision, double precision);

create function public.listar_comercios_home(
  p_ciudad text,
  p_lat double precision default null::double precision,
  p_lon double precision default null::double precision
)
returns table (
  id uuid,
  nombre text,
  logo_path text,
  banner_path text,
  distance_m double precision
)
language sql
stable
as $function$
  with user_point as (
    select case
      when p_lat is null or p_lon is null then null::geography
      else st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography
    end as geog
  ),
  comercios as (
    select
      c.id,
      c.nombre,
      c.logo_path,
      c.banner_path,
      min(
        case
          when up.geog is not null then public.st_distance(d.localizacion, up.geog)
          else null::double precision
        end
      ) as distance_m
    from public.comercio c
    join public.comercio_direccion cd on cd.id_comercio = c.id
    join public.direccion d on d.id = cd.id_direccion
    join public.ciudad ci on ci.id = d.id_ciudad
    cross join user_point up
    where c.online = false
      and nullif(btrim(c.banner_path), '') is not null
      and nullif(btrim(c.logo_path), '') is not null
      and public.promosapp_normalize(ci.nombre) = public.promosapp_normalize(p_ciudad)
    group by c.id, c.nombre, c.logo_path, c.banner_path
  )
  select id, nombre, logo_path, banner_path, distance_m
  from comercios
  order by distance_m nulls last, nombre;
$function$;

grant execute on function public.listar_comercios_home(text, double precision, double precision) to anon, authenticated;
