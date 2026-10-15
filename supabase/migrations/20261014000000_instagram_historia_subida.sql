-- Registra qué historias de Instagram ya se subieron, por publicación y día.
-- El panel /admin (con cliente service-role) inserta una fila al tocar la cruz
-- y así oculta esa fecha del listado "Subir a Instagram" sin sacar la promo
-- del resto de sus fechas.
--
-- RLS habilitado SIN policies a propósito: solo el service-role (backend)
-- puede leer/escribir; `anon`/`authenticated` no ven la tabla.

create table if not exists public.instagram_historia_subida (
  id_promo_publicacion uuid not null
    references public.promo_publicacion (id) on delete cascade,
  fecha date not null,
  created_at timestamptz not null default now(),
  primary key (id_promo_publicacion, fecha)
);

create index if not exists idx_instagram_historia_subida_fecha
  on public.instagram_historia_subida (fecha);

alter table public.instagram_historia_subida enable row level security;
