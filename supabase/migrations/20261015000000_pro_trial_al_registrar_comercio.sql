-- Un mes de Plan Pro gratis al registrar el comercio.
--
-- Cuando un vendedor crea su comercio queda con un mes de Plan Pro de regalo.
-- La fila se inserta acá (y no en el cliente) apenas se crea el `comercio`, así
-- que cubre los dos caminos de alta:
--   * `registrar_comercio`, desde /seller/nuevo-comercio.
--   * `handle_new_user`, cuando el alta manda los datos del comercio en el
--     metadata del signUp.
--
-- `getOwnSeller` deriva `is_pro` de tener una `suscripcion` ACTIVE contra un
-- plan PRO, así que con esta fila el vendedor queda Pro sin comprar nada.
--
-- Es idempotente: si el vendedor ya tiene alguna suscripción (por ejemplo, ya
-- compró Pro antes de crear el comercio), no se le regala el mes.

create or replace function public.promosapp_otorgar_pro_trial()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_plan_id uuid;
begin
  -- Un solo Pro de regalo por vendedor, y nunca encima de una suscripción que
  -- ya exista (comprada o de un comercio anterior).
  if exists (
    select 1
    from public.suscripcion s
    where s.id_vendedor = new.id_vendedor
  ) then
    return new;
  end if;

  select p.id
  into v_plan_id
  from public.plan p
  where p.tipo = 'PRO'
    and p.activo
  order by p.precio asc, p.created_at asc
  limit 1;

  if v_plan_id is null then
    return new;
  end if;

  insert into public.suscripcion (
    id_vendedor,
    id_plan,
    estado,
    inicio,
    fin,
    proveedor
  )
  values (
    new.id_vendedor,
    v_plan_id,
    'ACTIVE'::public.suscripcion_estado,
    now(),
    now() + interval '1 month',
    'TRIAL'
  );

  return new;
end;
$function$;

-- La función solo corre como trigger: nadie la llama a mano.
revoke all on function public.promosapp_otorgar_pro_trial() from public, anon, authenticated;

drop trigger if exists trg_comercio_pro_trial on public.comercio;
create trigger trg_comercio_pro_trial
  after insert on public.comercio
  for each row
  execute function public.promosapp_otorgar_pro_trial();
