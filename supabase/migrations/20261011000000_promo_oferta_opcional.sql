-- Publicar sin oferta: una promo no-DRAFT ya no exige tener oferta.
-- El editor permite dejar "Tipo de oferta" vacío, y muchas promos se explican
-- solo con el precio, así que la constraint pasa a permitir el caso sin oferta.
-- Se conserva el resto: la oferta personalizada no puede ser vacía ni convivir
-- con una oferta estándar (id_oferta XOR oferta_personalizada).
alter table public.promo
  drop constraint if exists promo_oferta_check;

alter table public.promo
  add constraint promo_oferta_check
  check (
    estado = 'DRAFT'::public.promo_estado
    or (oferta_personalizada is null)
    or (
      id_oferta is null
      and oferta_personalizada is not null
      and length(trim(oferta_personalizada)) > 0
    )
  );
