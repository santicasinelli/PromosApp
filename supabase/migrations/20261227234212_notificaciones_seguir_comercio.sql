-- Seguidores de comercios y notificaciones in-app.
--
-- `comercio_seguidor` guarda qué usuario sigue a qué comercio. Cuando el
-- comercio publica una promo (la promo queda PUBLISHED/ACTIVE y su
-- publicación ACTIVE/CONFIRMED), el trigger crea una fila en `notificacion`
-- para cada seguidor. Así cada usuario ve en su campana las promos nuevas de
-- los comercios que sigue, sin depender de que el vendedor avise a mano.
--
-- Las notificaciones las inserta únicamente el trigger (security definer);
-- el usuario autenticado solo puede leer las propias y marcarlas como leídas.

create table if not exists public.comercio_seguidor (
  id_usuario  uuid not null references public.usuario (id) on delete cascade,
  id_comercio uuid not null references public.comercio (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (id_usuario, id_comercio)
);

-- Para repartir notificaciones por comercio y para el conteo de seguidores.
create index if not exists comercio_seguidor_id_comercio_idx
  on public.comercio_seguidor (id_comercio, id_usuario);

create table if not exists public.notificacion (
  id          uuid primary key default gen_random_uuid(),
  id_usuario  uuid not null references public.usuario (id) on delete cascade,
  id_comercio uuid not null references public.comercio (id) on delete cascade,
  id_promo    uuid references public.promo (id) on delete cascade,
  tipo        text not null default 'promo_nueva'
    check (tipo in ('promo_nueva')),
  leida       boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Una sola notificación por usuario/promo/tipo: evita duplicados si se
-- reejecuta la activación o si la promo se actualiza varias veces.
create unique index if not exists notificacion_usuario_promo_tipo_key
  on public.notificacion (id_usuario, id_promo, tipo);

-- Feed del usuario (ordenado por fecha) y contador de no leídas.
create index if not exists notificacion_usuario_created_idx
  on public.notificacion (id_usuario, created_at desc);

create index if not exists notificacion_usuario_no_leidas_idx
  on public.notificacion (id_usuario)
  where not leida;

-- Índices para los borrados en cascada (comercio / promo / usuario).
create index if not exists notificacion_id_comercio_idx
  on public.notificacion (id_comercio);

create index if not exists notificacion_id_promo_idx
  on public.notificacion (id_promo);

alter table public.comercio_seguidor enable row level security;
alter table public.notificacion enable row level security;

-- ------------------------- comercio_seguidor -------------------------
revoke all on table public.comercio_seguidor from anon, authenticated;
grant select, insert, delete on table public.comercio_seguidor to authenticated;
grant select, insert, update, delete on table public.comercio_seguidor to service_role;

create policy "usuarios ven sus comercios seguidos"
on public.comercio_seguidor
for select
to authenticated
using (id_usuario = (select auth.uid()));

create policy "usuarios pueden seguir comercios"
on public.comercio_seguidor
for insert
to authenticated
with check (id_usuario = (select auth.uid()));

create policy "usuarios pueden dejar de seguir comercios"
on public.comercio_seguidor
for delete
to authenticated
using (id_usuario = (select auth.uid()));

-- --------------------------- notificacion ----------------------------
revoke all on table public.notificacion from anon, authenticated;
grant select on table public.notificacion to authenticated;
-- Solo la columna `leida` se puede modificar desde el cliente.
grant update (leida) on table public.notificacion to authenticated;
grant select, insert, update, delete on table public.notificacion to service_role;

create policy "usuarios ven sus notificaciones"
on public.notificacion
for select
to authenticated
using (id_usuario = (select auth.uid()));

create policy "usuarios marcan sus notificaciones como leidas"
on public.notificacion
for update
to authenticated
using (id_usuario = (select auth.uid()))
with check (id_usuario = (select auth.uid()));

-- ------------------- trigger: promo publicada -> avisos ----------------
create or replace function public.promosapp_notificar_promo_publicada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_promo_id uuid;
begin
  -- El mismo trigger se usa desde `promo` y desde `promo_publicacion`.
  if tg_table_name = 'promo_publicacion' then
    v_promo_id := new.id_promo;
  else
    v_promo_id := new.id;
  end if;

  -- Recién cuando la promo está publicada/activa y tiene una publicación
  -- vigente corresponde avisar. Un DRAFT o una promo sin publicación no
  -- generan notificación.
  if not exists (
    select 1
    from public.promo p
    join public.promo_publicacion pp on pp.id_promo = p.id
    where p.id = v_promo_id
      and p.estado in (
        'PUBLISHED'::public.promo_estado,
        'ACTIVE'::public.promo_estado
      )
      and pp.estado in (
        'ACTIVE'::public.publicacion_estado,
        'CONFIRMED'::public.publicacion_estado
      )
  ) then
    return null;
  end if;

  insert into public.notificacion (id_usuario, id_comercio, id_promo, tipo)
  select s.id_usuario, p.id_comercio, p.id, 'promo_nueva'
  from public.promo p
  join public.comercio_seguidor s on s.id_comercio = p.id_comercio
  where p.id = v_promo_id
  on conflict (id_usuario, id_promo, tipo) do nothing;

  return null;
end;
$function$;

revoke all on function public.promosapp_notificar_promo_publicada() from public, anon, authenticated;
grant execute on function public.promosapp_notificar_promo_publicada() to service_role;

-- La publicación confirmada/activa es el momento real en que la promo sube a
-- la app (checkout pago y Plan Pro insertan `promo_publicacion` al final).
drop trigger if exists trg_notificar_promo_publicacion on public.promo_publicacion;
create trigger trg_notificar_promo_publicacion
after insert or update of estado on public.promo_publicacion
for each row
when (
  new.estado in (
    'ACTIVE'::public.publicacion_estado,
    'CONFIRMED'::public.publicacion_estado
  )
)
execute function public.promosapp_notificar_promo_publicada();

-- Cubre también el orden inverso (publicación creada antes de que la promo
-- pase a PUBLISHED/ACTIVE) sin duplicar gracias al índice único.
drop trigger if exists trg_notificar_promo_estado on public.promo;
create trigger trg_notificar_promo_estado
after update of estado on public.promo
for each row
when (
  new.estado in (
    'PUBLISHED'::public.promo_estado,
    'ACTIVE'::public.promo_estado
  )
  and old.estado is distinct from new.estado
)
execute function public.promosapp_notificar_promo_publicada();
