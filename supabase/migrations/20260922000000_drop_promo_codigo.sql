-- Elimina la columna `codigo` de la promo exclusiva y su índice único parcial:
-- la lógica de códigos de 6 caracteres se quitó del editor y de la API.
DROP INDEX IF EXISTS public.ux_promo_codigo;

ALTER TABLE public.promo DROP COLUMN IF EXISTS codigo;
