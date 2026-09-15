-- Drop overly strict origen_check that required exactly one of
-- id_plan_publicacion or id_suscripcion. In practice, publications
-- may not always have one set (e.g. manual test data, migrations).
alter table public.promo_publicacion
  drop constraint if exists promo_publicacion_origen_check;
