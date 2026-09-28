-- Canal de venta a nivel de PROMO (no de comercio).
--
-- El trigger de 20260927000000 asignaba "enlocal"/"online" a partir de
-- `comercio.online`, o sea el canal era del comercio. Eso está mal: un comercio
-- con local físico también puede vender online, y una promo online no es
-- lo mismo que una promo presencial. El canal va en la promo:
--
--   comercio online  -> la promo solo puede ser 'online' (no hay dónde retirar)
--   comercio local    -> la promo puede ser 'enlocal', 'online' o 'ambas'
--
-- `canal` reemplaza esa derivación y los triggers projectan el valor a las
-- filas de promo_filtro que consume el FilterBar.
create type public.promo_canal as enum ('enlocal', 'online', 'ambas');

alter table public.promo
  add column if not exists canal public.promo_canal not null default 'enlocal';

comment on column public.promo.canal is
  'Dónde se puede_redimir la promo: enlocal (presencial), online o ambas. Un comercio online solo admite ''online''.';

-- Backfill: los promos de comercios online quedan en 'online', el resto ya
-- quedó en 'enlocal' por el default (que coincide con lo que tenía antes:
-- un comercio con dirección es, por la constraint, local).
update public.promo p
set canal = 'online'::public.promo_canal
from public.comercio c
where c.id = p.id_comercio
  and c.online
  and p.canal <> 'online'::public.promo_canal;

-- El comentario original decía que la tabla no se escribía a mano. Ahora el
-- vendedor sí escribe dos filas (enefectivo y contarjeta) desde el editor; el
-- resto sigue siendo del trigger.
comment on table public.promo_filtro is
  'Qué filtros tiene cada promo. Los derivados (exclusivas, enlocal, online, destacadas, nuevas, vencepronto) los mantienen triggers; enefectivo y contarjeta los elige el vendedor.';

-- ------------------------------------------------- Regla: comercio online => canal online
-- Un CHECK no puede mirar otra tabla, así que la regla va en un trigger.
create or replace function public.promosapp_validar_canal_promo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_online boolean;
begin
  select c.online into v_online
  from public.comercio c
  where c.id = new.id_comercio;

  if coalesce(v_online, false) and new.canal <> 'online'::public.promo_canal then
    raise exception
      'Tu comercio es online, así que la promo solo puede ser online (recibida % / en local / ambas no aplican)',
      new.canal
      using errcode = 'check_violation';
  end if;
  return new;
end;
$function$;

drop trigger if exists promo_validar_canal on public.promo;
create trigger promo_validar_canal
  before insert or update of canal, id_comercio on public.promo
  for each row execute function public.promosapp_validar_canal_promo();

-- ------------------------------------------- Proyección canal -> promo_filtro
-- 'ambas' deja las dos filas; por eso el filtro "En local" y el "Online" no
-- son excluyentes a nivel de promo (sí lo son a nivel de comercio).
create or replace function public.promosapp_sync_filtros_canal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  delete from public.promo_filtro pf
  where pf.id_promo = new.id
    and pf.id_filtro in (select id from public.filtros where slug in ('enlocal', 'online'));

  insert into public.promo_filtro (id_promo, id_filtro)
  select new.id, f.id
  from public.filtros f
  where (f.slug = 'enlocal' and new.canal in ('enlocal', 'ambas'))
     or (f.slug = 'online'  and new.canal in ('online',  'ambas'))
  on conflict do nothing;

  return null;
end;
$function$;

drop trigger if exists promo_sync_filtros_canal on public.promo;
create trigger promo_sync_filtros_canal
  after insert or update of canal on public.promo
  for each row execute function public.promosapp_sync_filtros_canal();

-- ------------------------------------------------- Reacción a comercio.online
-- Reescribe el trigger de 20260927000000, que derivaba el canal del comercio.
-- Ahora el comercio solo acota el dominio:
--   -> pasa a online: sus promos quedan forzadas en 'online'.
--   -> deja de ser online: no se toca el canal de nadie; 'online' y 'ambas'
--      ya son legales para un comercio con dirección.
create or replace function public.promosapp_sync_filtros_comercio()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.online is not distinct from old.online then
    return null;
  end if;

  if new.online then
    update public.promo
    set canal = 'online'::public.promo_canal
    where id_comercio = new.id
      and canal <> 'online'::public.promo_canal;
  else
    -- Vuelve a ser local: se re-proyecta cada promo desde su propio canal.
    update public.promo set canal = canal where id_comercio = new.id;
  end if;

  return null;
end;
$function$;

-- Re-sincroniza las filas existentes de enlocal/online desde el canal real,
-- para que el cambio sea idempotente y no dependa del backfill anterior.
update public.promo set canal = canal;
