-- Nueva categoría "Movilidad & transporte" entre "Entretenimiento" (orden 9)
-- y "Otros" (que pasa de 10 a 11). Imagen en bucket storage `categorias` (público):
-- public/categoria/movilidadytransporte.webp ya subida.
begin;

insert into public.categoria (nombre, orden, imagen)
values ('Movilidad & transporte', 10, 'movilidadytransporte.webp')
on conflict (nombre) do nothing;

-- Si la fila ya existía (idempotencia), garantizamos orden e imagen igualmente.
update public.categoria set orden = 10, imagen = 'movilidadytransporte.webp'
  where nombre = 'Movilidad & transporte';

-- Corre "Otros" detrás de la nueva categoría.
update public.categoria set orden = 11 where nombre = 'Otros';

commit;
