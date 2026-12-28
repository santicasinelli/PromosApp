-- Promos bancarias: catálogo de bancos / medios de pago y promos por comercio.
--
-- * `banco`: lista pública de bancos y billeteras (imagen en /public/bancos).
-- * `promo_bancaria`: las promos que cada comercio carga en el wizard
--   (banco/medio de pago, título y condiciones). Se muestran en el perfil del
--   comercio, arriba de "Promos activas".

create table if not exists public.banco (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null unique,
  slug       text not null unique,
  imagen     text not null,
  orden      integer not null default 0,
  activo     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.promo_bancaria (
  id           uuid primary key default gen_random_uuid(),
  id_comercio  uuid not null references public.comercio (id) on delete cascade,
  id_banco     uuid not null references public.banco (id) on delete restrict,
  titulo       text not null check (char_length(btrim(titulo)) between 1 and 120),
  condiciones  text not null check (char_length(btrim(condiciones)) between 1 and 2000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists promo_bancaria_id_comercio_idx
  on public.promo_bancaria (id_comercio, created_at);

create index if not exists promo_bancaria_id_banco_idx
  on public.promo_bancaria (id_banco);

alter table public.banco enable row level security;
alter table public.promo_bancaria enable row level security;

-- Catálogo público de solo lectura para los clientes.
revoke all on table public.banco from anon, authenticated;
grant select on table public.banco to anon, authenticated;
grant select, insert, update, delete on table public.banco to service_role;

create policy "catalogo de bancos visible"
on public.banco
for select
to anon, authenticated
using (true);

-- Las promos bancarias son públicas (se ven en el perfil del comercio) y solo
-- el vendedor dueño del comercio (o un admin) puede crearlas/editar/borrar.
revoke all on table public.promo_bancaria from anon, authenticated;
grant select on table public.promo_bancaria to anon, authenticated;
grant insert, update, delete on table public.promo_bancaria to authenticated;
grant select, insert, update, delete on table public.promo_bancaria to service_role;

create policy "promos bancarias visibles"
on public.promo_bancaria
for select
to anon, authenticated
using (true);

create policy "vendedor administra sus promos bancarias"
on public.promo_bancaria
for all
to authenticated
using (
  exists (
    select 1
    from public.comercio c
    where c.id = promo_bancaria.id_comercio
      and (c.id_vendedor = (select auth.uid()) or public.is_admin())
  )
)
with check (
  exists (
    select 1
    from public.comercio c
    where c.id = promo_bancaria.id_comercio
      and (c.id_vendedor = (select auth.uid()) or public.is_admin())
  )
);

drop trigger if exists trg_promo_bancaria_updated_at on public.promo_bancaria;
create trigger trg_promo_bancaria_updated_at
before update on public.promo_bancaria
for each row
execute function public.set_updated_at();

-- RPC para el catálogo (misma idea que `listar_ciudades`).
create or replace function public.listar_bancos(
  p_q text default null,
  p_limite integer default 100
)
returns table (
  id uuid,
  nombre text,
  slug text,
  imagen text
)
language sql
stable
security invoker
set search_path = ''
as $function$
  select b.id, b.nombre, b.slug, b.imagen
  from public.banco b
  where b.activo
    and (
      p_q is null
      or public.promosapp_normalize(b.nombre) like '%' || public.promosapp_normalize(p_q) || '%'
    )
  order by b.orden, b.nombre
  limit greatest(1, least(coalesce(p_limite, 100), 100));
$function$;

revoke all on function public.listar_bancos(text, integer) from public;
grant execute on function public.listar_bancos(text, integer) to anon, authenticated;

insert into public.banco (nombre, slug, imagen, orden) values
  ('Banco Nación', 'banco-nacion', '/bancos/banco-nacion.svg', 10),
  ('Banco Provincia', 'banco-provincia', '/bancos/banco-provincia.svg', 20),
  ('Banco Galicia', 'banco-galicia', '/bancos/banco-galicia.svg', 30),
  ('Santander', 'santander', '/bancos/santander.svg', 40),
  ('BBVA', 'bbva', '/bancos/bbva.svg', 50),
  ('Banco Macro', 'banco-macro', '/bancos/banco-macro.svg', 60),
  ('Banco Ciudad', 'banco-ciudad', '/bancos/banco-ciudad.svg', 70),
  ('ICBC', 'icbc', '/bancos/icbc.svg', 80),
  ('HSBC', 'hsbc', '/bancos/hsbc.svg', 90),
  ('Banco Credicoop', 'banco-credicoop', '/bancos/banco-credicoop.svg', 100),
  ('Banco Supervielle', 'banco-supervielle', '/bancos/banco-supervielle.svg', 110),
  ('Banco Hipotecario', 'banco-hipotecario', '/bancos/banco-hipotecario.svg', 120),
  ('Banco Itaú', 'banco-itau', '/bancos/banco-itau.svg', 130),
  ('Banco Patagonia', 'banco-patagonia', '/bancos/banco-patagonia.svg', 140),
  ('Banco Comafi', 'banco-comafi', '/bancos/banco-comafi.svg', 150),
  ('Banco BIND', 'banco-bind', '/bancos/banco-bind.svg', 160),
  ('Brubank', 'brubank', '/bancos/brubank.svg', 170),
  ('Ualá', 'uala', '/bancos/uala.svg', 180),
  ('Mercado Pago', 'mercado-pago', '/bancos/mercado-pago.svg', 190),
  ('Naranja X', 'naranja-x', '/bancos/naranja-x.svg', 200),
  ('Personal Pay', 'personal-pay', '/bancos/personal-pay.svg', 210),
  ('Lemon Cash', 'lemon-cash', '/bancos/lemon-cash.svg', 220),
  ('Prex', 'prex', '/bancos/prex.svg', 230),
  ('Modo', 'modo', '/bancos/modo.svg', 240)
on conflict (slug) do update
  set nombre = excluded.nombre,
      imagen = excluded.imagen,
      orden = excluded.orden,
      activo = true;
