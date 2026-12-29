-- Varias direcciones por comercio.
--
-- Hasta ahora `comercio.id_direccion` guardaba una única dirección. Ahora la
-- relación vive en `comercio_direccion` (un comercio puede tener N direcciones
-- y cada dirección pertenece a un solo comercio). Las promos siguen colgando
-- del comercio, no de la dirección: son las mismas en todas sus sucursales.

create table if not exists public.comercio_direccion (
  id_comercio uuid not null references public.comercio(id) on delete cascade,
  id_direccion uuid not null references public.direccion(id) on delete cascade,
  es_principal boolean not null default false,
  orden integer not null default 0,
  created_at timestamp with time zone not null default now(),
  primary key (id_comercio, id_direccion),
  unique (id_direccion)
);

create index if not exists idx_comercio_direccion_comercio
  on public.comercio_direccion (id_comercio);

-- Migrar las direcciones actuales (la única que tenía cada comercio pasa a ser
-- su dirección principal).
insert into public.comercio_direccion (id_comercio, id_direccion, es_principal, orden)
select c.id, c.id_direccion, true, 0
from public.comercio c
where c.id_direccion is not null
on conflict (id_comercio, id_direccion) do nothing;

alter table public.comercio drop constraint if exists comercio_online_direccion_check;
-- Esta policy vieja dependía de `comercio.id_direccion`; hay que quitarla antes
-- de borrar la columna.
drop policy if exists "vendedor actualiza direccion de su comercio" on public.direccion;
alter table public.comercio drop column if exists id_direccion;

-- RLS y permisos de la tabla puente.
alter table public.comercio_direccion enable row level security;

grant select on table public.comercio_direccion to anon, authenticated;
grant insert, update, delete on table public.comercio_direccion to authenticated;
grant all on table public.comercio_direccion to service_role;

drop policy if exists "direcciones de comercios visibles" on public.comercio_direccion;
create policy "direcciones de comercios visibles"
  on public.comercio_direccion
  for select
  to anon, authenticated
  using (true);

drop policy if exists "vendedores administran direcciones de sus comercios" on public.comercio_direccion;
create policy "vendedores administran direcciones de sus comercios"
  on public.comercio_direccion
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.comercio c
      where c.id = id_comercio
        and (c.id_vendedor = (select auth.uid()) or public.is_admin())
    )
  )
  with check (
    exists (
      select 1
      from public.comercio c
      where c.id = id_comercio
        and (c.id_vendedor = (select auth.uid()) or public.is_admin())
    )
  );

-- `direccion` ahora se edita/elimina si pertenece a un comercio del vendedor
-- (la relación está en `comercio_direccion`).
create policy "vendedor actualiza direccion de su comercio"
  on public.direccion
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.comercio_direccion cd
      join public.comercio c on c.id = cd.id_comercio
      where cd.id_direccion = direccion.id
        and (c.id_vendedor = (select auth.uid()) or public.is_admin())
    )
  )
  with check (
    exists (
      select 1
      from public.comercio_direccion cd
      join public.comercio c on c.id = cd.id_comercio
      where cd.id_direccion = direccion.id
        and (c.id_vendedor = (select auth.uid()) or public.is_admin())
    )
  );

drop policy if exists "vendedor elimina direccion de su comercio" on public.direccion;
create policy "vendedor elimina direccion de su comercio"
  on public.direccion
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.comercio_direccion cd
      join public.comercio c on c.id = cd.id_comercio
      where cd.id_direccion = direccion.id
        and (c.id_vendedor = (select auth.uid()) or public.is_admin())
    )
  );
