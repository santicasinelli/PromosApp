-- En un mismo turno, la apertura siempre debe ser anterior al cierre
-- (no se permiten turnos que crucen la medianoche ni duración nula).
alter table public.comercio_horario
  drop constraint if exists comercio_horario_apertura_cierre_check;
alter table public.comercio_horario
  add constraint comercio_horario_apertura_cierre_check
  check ( apertura < cierre );

alter table public.comercio_horario
  drop constraint if exists comercio_horario_apertura_2_cierre_2_distintos_check;
alter table public.comercio_horario
  drop constraint if exists comercio_horario_apertura_2_cierre_2_check;
alter table public.comercio_horario
  add constraint comercio_horario_apertura_2_cierre_2_check
  check ( apertura_2 is null or apertura_2 < cierre_2 );