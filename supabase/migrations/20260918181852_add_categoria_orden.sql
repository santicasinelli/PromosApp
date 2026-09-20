-- Orden de visualización de las categorías (común/home y filtros).
alter table public.categoria add column if not exists orden integer;

update public.categoria set orden = 1 where nombre = 'Resto & Bar';
update public.categoria set orden = 2 where nombre = 'Helados & Cafés';
update public.categoria set orden = 3 where nombre = 'Almacén & Super';
update public.categoria set orden = 4 where nombre = 'Electro';
update public.categoria set orden = 5 where nombre = 'Indumentaria';
update public.categoria set orden = 6 where nombre = 'Belleza';
update public.categoria set orden = 7 where nombre = 'Deportes';
update public.categoria set orden = 8 where nombre = 'Hogar & Deco';
update public.categoria set orden = 9 where nombre = 'Entretenimiento';
update public.categoria set orden = 10 where nombre = 'Vehiculos';
update public.categoria set orden = 11 where nombre = 'Otros';

alter table public.categoria alter column orden set not null;