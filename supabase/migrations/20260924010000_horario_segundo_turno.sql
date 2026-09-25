-- Segundo turno por día en horarios del comercio.
-- Un comercio puede cerrar y volver a abrir el mismo día (2 horarios).
alter table public.comercio_horario
  add column if not exists apertura_2 time without time zone,
  add column if not exists cierre_2 time without time zone;

-- La franja adicional es completa: apertura y cierre juntos (o ninguno).
alter table public.comercio_horario
  drop constraint if exists comercio_horario_apertura_2_cierre_2_ambos_check;
alter table public.comercio_horario
  add constraint comercio_horario_apertura_2_cierre_2_ambos_check
  check ( (apertura_2 is null) = (cierre_2 is null) );

alter table public.comercio_horario
  drop constraint if exists comercio_horario_apertura_2_cierre_2_distintos_check;
alter table public.comercio_horario
  add constraint comercio_horario_apertura_2_cierre_2_distintos_check
  check ( apertura_2 is null or apertura_2 <> cierre_2 );