-- Catálogo de categorías y subcategorías (fuente: src/lib/productCatalog.ts).
-- Cada promo pertenece a una única categoría y a una única subcategoría de
-- esa categoría; la FK compuesta garantiza que la subcategoría corresponda.

create table public.catalogo_categoria (
  slug text primary key,
  nombre text not null,
  orden integer not null default 0,
  legacy_categoria_id uuid references public.categoria(id) on delete set null,
  created_at timestamp with time zone not null default now()
);

create table public.catalogo_subcategoria (
  categoria_slug text not null references public.catalogo_categoria(slug) on update cascade on delete cascade,
  slug text not null,
  nombre text not null,
  orden integer not null default 0,
  created_at timestamp with time zone not null default now(),
  primary key (categoria_slug, slug)
);

alter table public.catalogo_categoria enable row level security;
alter table public.catalogo_subcategoria enable row level security;

revoke all on table public.catalogo_categoria from anon, authenticated;
revoke all on table public.catalogo_subcategoria from anon, authenticated;
grant select on table public.catalogo_categoria to anon, authenticated;
grant select on table public.catalogo_subcategoria to anon, authenticated;
grant all on table public.catalogo_categoria to service_role;
grant all on table public.catalogo_subcategoria to service_role;

create policy "catalogo de categorias visible"
  on public.catalogo_categoria
  for select
  to anon, authenticated
  using (true);

create policy "catalogo de subcategorias visible"
  on public.catalogo_subcategoria
  for select
  to anon, authenticated
  using (true);

insert into public.catalogo_categoria (slug, nombre, orden) values
  ('alimentos', 'Alimentos', 10),
  ('bebidas', 'Bebidas', 20),
  ('hogar', 'Hogar y jardín', 30),
  ('belleza', 'Salud y belleza', 40),
  ('comidas', 'Resto & Bar', 50),
  ('cafe', 'Café & Helado', 60),
  ('tecnologia', 'Tecnología y electro', 70),
  ('moda', 'Ropa y calzado', 80),
  ('deportes', 'Deportes y fitness', 90),
  ('salidas', 'Entretenimiento', 100),
  ('movilidad', 'Movilidad', 110),
  ('otros', 'Más productos', 120)
on conflict (slug) do update
  set nombre = excluded.nombre,
      orden = excluded.orden;

update public.catalogo_categoria cc
set legacy_categoria_id = c.id
from (values
  ('alimentos', 'Almacén & Super'),
  ('bebidas', 'Almacén & Super'),
  ('hogar', 'Hogar & Deco'),
  ('belleza', 'Belleza'),
  ('comidas', 'Resto & Bar'),
  ('cafe', 'Café & Helado'),
  ('tecnologia', 'Electro'),
  ('moda', 'Indumentaria'),
  ('deportes', 'Deportes'),
  ('salidas', 'Entretenimiento'),
  ('movilidad', 'Movilidad & transporte'),
  ('otros', 'Otros')
) as m(slug, legacy_nombre)
join public.categoria c
  on public.promosapp_normalize(c.nombre) = public.promosapp_normalize(m.legacy_nombre)
where cc.slug = m.slug;

insert into public.catalogo_subcategoria (categoria_slug, slug, nombre, orden) values
  ('alimentos', 'lacteos', 'Lácteos y quesos', 10),
  ('alimentos', 'desayuno', 'Desayuno e infusiones', 20),
  ('alimentos', 'almacen', 'Despensa', 30),
  ('alimentos', 'panaderia', 'Panadería y galletitas', 40),
  ('alimentos', 'snacks', 'Snacks y golosinas', 50),
  ('alimentos', 'carnes', 'Carnes y fiambres', 60),
  ('alimentos', 'frescos', 'Frutas y verduras', 70),
  ('alimentos', 'naturales', 'Dietética y semillas', 80),
  ('alimentos', 'congelados', 'Congelados y postres', 90),
  ('bebidas', 'vinos', 'Vinos y espumantes', 10),
  ('bebidas', 'cervezas', 'Cervezas', 20),
  ('bebidas', 'aperitivos', 'Aperitivos y destilados', 30),
  ('bebidas', 'aguas', 'Aguas y saborizadas', 40),
  ('bebidas', 'jugos', 'Gaseosas y jugos', 50),
  ('hogar', 'limpieza', 'Limpieza', 10),
  ('hogar', 'lavado', 'Lavado de ropa', 20),
  ('hogar', 'papeles', 'Papeles y descartables', 30),
  ('hogar', 'decoracion', 'Decoración', 40),
  ('hogar', 'plantas', 'Plantas y jardín', 50),
  ('hogar', 'muebles', 'Muebles', 60),
  ('hogar', 'cocina', 'Cocina y bazar', 70),
  ('hogar', 'blanco', 'Cama y baño', 80),
  ('hogar', 'herramientas', 'Ferretería', 90),
  ('belleza', 'higiene', 'Higiene personal', 10),
  ('belleza', 'panales', 'Pañales', 20),
  ('belleza', 'dental', 'Higiene bucal', 30),
  ('belleza', 'cabello', 'Pelo y peluquería', 40),
  ('belleza', 'piel', 'Cuidado de la piel', 50),
  ('belleza', 'maquillaje', 'Maquillaje y uñas', 60),
  ('belleza', 'perfumes', 'Perfumes', 70),
  ('belleza', 'estetica', 'Estética y bienestar', 80),
  ('comidas', 'hamburguesas', 'Hamburguesas', 10),
  ('comidas', 'pizzas', 'Pizzas y empanadas', 20),
  ('comidas', 'sushi', 'Sushi', 30),
  ('comidas', 'tragos', 'Tragos', 40),
  ('comidas', 'restaurantes', 'Restaurantes y parrillas', 50),
  ('comidas', 'bares', 'Bares', 60),
  ('cafe', 'cafeteria', 'Cafetería y meriendas', 10),
  ('cafe', 'helados', 'Helados', 20),
  ('tecnologia', 'telefonia', 'Celulares y accesorios', 10),
  ('tecnologia', 'audio', 'TV y audio', 20),
  ('tecnologia', 'computacion', 'Computación y gaming', 30),
  ('tecnologia', 'electro', 'Electrodomésticos', 40),
  ('tecnologia', 'energia', 'Pilas y baterías', 50),
  ('moda', 'ropa', 'Ropa', 10),
  ('moda', 'calzado', 'Calzado', 20),
  ('moda', 'accesorios', 'Accesorios', 30),
  ('deportes', 'gimnasios', 'Gimnasios y clases', 10),
  ('deportes', 'deportivo', 'Equipamiento deportivo', 20),
  ('deportes', 'suplementos', 'Suplementos', 30),
  ('salidas', 'cine', 'Cine y espectáculos', 10),
  ('salidas', 'actividades', 'Juegos y actividades', 20),
  ('movilidad', 'autos', 'Autos y motos', 10),
  ('movilidad', 'combustible', 'Combustible', 20),
  ('movilidad', 'bicis', 'Bicicletas', 30),
  ('movilidad', 'viajes', 'Transporte y viajes', 40),
  ('otros', 'bebes', 'Bebés y niños', 10),
  ('otros', 'mascotas', 'Mascotas', 20),
  ('otros', 'regalos', 'Regalos y librería', 30)
on conflict (categoria_slug, slug) do update
  set nombre = excluded.nombre,
      orden = excluded.orden;

-- Categoría y subcategoría únicas por promo.
alter table public.promo
  add column if not exists categoria_slug text,
  add column if not exists subcategoria_slug text;

alter table public.promo
  add constraint promo_categoria_subcategoria_fkey
  foreign key (categoria_slug, subcategoria_slug)
  references public.catalogo_subcategoria (categoria_slug, slug)
  on update cascade;

alter table public.promo
  add constraint promo_categoria_subcategoria_par_check
  check ((categoria_slug is null) = (subcategoria_slug is null));

-- Mantiene sincronizada la categoría histórica (id_categoria) para los RPCs
-- viejos (mapa, checkout, buscador legado) sin duplicar la fuente de verdad.
create or replace function public.promosapp_sync_categoria_promo()
returns trigger
language plpgsql
as $function$
begin
  if new.categoria_slug is null then
    new.id_categoria := null;
  else
    select cc.legacy_categoria_id
      into new.id_categoria
      from public.catalogo_categoria cc
     where cc.slug = new.categoria_slug;
  end if;
  return new;
end;
$function$;

create trigger trg_promo_sync_categoria
before insert or update of categoria_slug on public.promo
for each row
execute function public.promosapp_sync_categoria_promo();

-- Una promo publicada o activa siempre debe tener categoría y subcategoría.
-- Los borradores pueden quedar vacíos hasta que el vendedor las elija.
create or replace function public.promosapp_validar_categoria_promo()
returns trigger
language plpgsql
as $function$
begin
  if new.estado in ('PUBLISHED'::public.promo_estado, 'ACTIVE'::public.promo_estado)
     and (new.categoria_slug is null or new.subcategoria_slug is null) then
    raise exception 'La promoción debe tener una categoría y una subcategoría.'
      using errcode = '23514';
  end if;
  return new;
end;
$function$;

create trigger trg_promo_validar_categoria
before insert or update on public.promo
for each row
execute function public.promosapp_validar_categoria_promo();

-- Mapa id -> categoría/subcategoría para el índice del buscador.
create or replace function public.promosapp_categorias_promos()
returns table (id uuid, categoria_slug text, subcategoria_slug text)
language sql
stable
security definer
set search_path = ''
as $function$
  select p.id, p.categoria_slug, p.subcategoria_slug
  from public.promo p
  where p.categoria_slug is not null
    and p.subcategoria_slug is not null;
$function$;

revoke all on function public.promosapp_categorias_promos() from public;
grant execute on function public.promosapp_categorias_promos() to anon, authenticated;
