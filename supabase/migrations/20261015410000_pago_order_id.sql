-- Mercado Pago devuelve, además del id del pago, un id de orden
-- (`payment.order.id`, con `payment.order.type = 'mercadopago'`): es el
-- "Order ID" que muestra su panel y el que suele pedir soporte para cruzar una
-- operación. Hasta ahora solo guardábamos `proveedor_id` (el id del pago), así
-- que para ver el Order ID había que ir a la API de Mercado Pago.
--
-- Se guarda acá, en el pago, porque es un dato del pago (no de nuestra orden):
-- `orden.id` sigue siendo nuestro identificador y el `external_reference` que
-- mandamos al crear la preferencia.
--
-- Los pagos viejos quedan en NULL (se pueden rellenar consultando la API); los
-- nuevos lo escriben desde el webhook.

alter table public.pago
  add column if not exists proveedor_orden_id text;

comment on column public.pago.proveedor_orden_id is
  'ID de la orden del proveedor (Mercado Pago: payment.order.id).';
