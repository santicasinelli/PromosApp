-- Imagen de cada categoría (bucket storage `categorias`, ahora público) y
-- baja de la categoría Vehiculos (sin imagen asociada).
update storage.buckets set public = true where id = 'categorias';

alter table public.categoria add column if not exists imagen text;

update public.categoria set imagen = 'restoybar.webp' where nombre = 'Resto & Bar';
update public.categoria set imagen = 'cafeyhelado.webp' where nombre in ('Café & Helado', 'Helados & Cafés');
update public.categoria set imagen = 'Almacenysuper.webp' where nombre = 'Almacén & Super';
update public.categoria set imagen = 'Electro.webp' where nombre = 'Electro';
update public.categoria set imagen = 'indumentaria.webp' where nombre = 'Indumentaria';
update public.categoria set imagen = 'Belleza.webp' where nombre = 'Belleza';
update public.categoria set imagen = 'deportes.webp' where nombre = 'Deportes';
update public.categoria set imagen = 'hogarydeco.webp' where nombre = 'Hogar & Deco';
update public.categoria set imagen = 'entradas.webp' where nombre = 'Entretenimiento';
update public.categoria set imagen = 'otros.webp' where nombre = 'Otros';

delete from public.categoria where nombre = 'Vehiculos';

update public.categoria set orden = 1 where nombre = 'Resto & Bar';
update public.categoria set orden = 2 where nombre in ('Café & Helado', 'Helados & Cafés');
update public.categoria set orden = 3 where nombre = 'Almacén & Super';
update public.categoria set orden = 4 where nombre = 'Electro';
update public.categoria set orden = 5 where nombre = 'Indumentaria';
update public.categoria set orden = 6 where nombre = 'Belleza';
update public.categoria set orden = 7 where nombre = 'Deportes';
update public.categoria set orden = 8 where nombre = 'Hogar & Deco';
update public.categoria set orden = 9 where nombre = 'Entretenimiento';
update public.categoria set orden = 10 where nombre = 'Otros';

update public.categoria set imagen = 'otros.webp' where imagen is null;

alter table public.categoria alter column imagen set not null;