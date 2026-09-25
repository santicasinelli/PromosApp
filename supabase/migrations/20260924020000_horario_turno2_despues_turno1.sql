-- Regla de coherencia entre turnos: el segundo turno debe abrir después
-- del cierre del primer turno. Así no hay superposiciones ni ambigüedades.
alter table public.comercio_horario
  drop constraint if exists comercio_horario_turno2_despues_turno1_check;
alter table public.comercio_horario
  add constraint comercio_horario_turno2_despues_turno1_check
  check ( apertura_2 is null or cierre < apertura_2 );