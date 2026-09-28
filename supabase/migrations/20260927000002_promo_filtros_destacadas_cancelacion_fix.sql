-- Corrección de promo_filtros: el trigger de "destacadas" no cubría la
-- cancelación de la publicación.
--
-- El trigger era `after insert or update of destacar or delete`. La lista de
-- columnas de un trigger UPDATE hace que solo dispare si esas columnas
-- aparecen en el SET. Cancelar una publicación cambia `estado`, no `destacar`,
-- así que el trigger no corría y la fila en promo_filtro quedaba viva con una
-- publicación CANCELLED.
--
-- Impacto: una promo con dos publicaciones (una destacada y activa, otra
-- cancelada) quedaba marcada como "destacadas" y el RPC la devolvía en ese
-- filtro, aunque ya no lo fuera. Verificado: E3 -> n_destacadas = 1 con
-- estado = CANCELLED.
--
-- Se agrega `estado` a la lista. Se mantiene restrictivo (no `update` a secas)
-- porque estado + destacar son los dos campos que decide si una publicación
-- cuenta como destacada; id_promo no se reasigna en la práctica.
drop trigger if exists publicacion_sync_filtros on public.promo_publicacion;
create trigger publicacion_sync_filtros
  after insert or update of destacar, estado or delete on public.promo_publicacion
  for each row execute function public.promosapp_sync_filtros_publicacion();
