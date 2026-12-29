-- Bancos/medios de pago extra para las promos bancarias de Monarca
-- (Cuenta DNI, Elebar, Favacard y la promoción para clientes Monarca).
insert into public.banco (nombre, slug, imagen, orden) values
  ('Cuenta DNI', 'cuenta-dni', '/bancos/cuenta-dni.svg', 250),
  ('Elebar', 'elebar', '/bancos/elebar.svg', 260),
  ('Favacard', 'favacard', '/bancos/favacard.svg', 270),
  ('Monarca', 'monarca', '/bancos/monarca.svg', 280)
on conflict (slug) do update
  set nombre = excluded.nombre,
      imagen = excluded.imagen,
      orden = excluded.orden,
      activo = true;
