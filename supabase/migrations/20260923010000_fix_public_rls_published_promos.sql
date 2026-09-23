-- Fix: la Home quedaba vacía con la sesión cerrada aunque hubiera promos.
-- Las promos pagadas pasan a estado PUBLISHED (via webhook de MP), pero las
-- policies RLS públicas (anon/authenticated) solo exponían estado ACTIVE.
-- promosapp_card_base filtra ACTIVE o PUBLISHED, así que al leer como anónimo
-- el RLS ocultaba todo. Se amplían las policies de SELECT públicas para
-- exponer también PUBLISHED.

ALTER POLICY "publico puede ver promos activas" ON public.promo
  USING (estado IN ('ACTIVE'::public.promo_estado, 'PUBLISHED'::public.promo_estado));

ALTER POLICY "publicaciones de promos activas visibles" ON public.promo_publicacion
  USING (
    EXISTS (
      SELECT 1 FROM public.promo p
      WHERE p.id = promo_publicacion.id_promo
        AND p.estado IN ('ACTIVE'::public.promo_estado, 'PUBLISHED'::public.promo_estado)
    )
  );

ALTER POLICY "imagenes de promos activas o propias" ON public.promo_imagen
  USING (
    EXISTS (
      SELECT 1
      FROM public.promo p
      JOIN public.comercio c ON c.id = p.id_comercio
      WHERE p.id = promo_imagen.id_promo
        AND (
          p.estado IN ('ACTIVE'::public.promo_estado, 'PUBLISHED'::public.promo_estado)
          OR c.id_vendedor = auth.uid()
          OR is_admin()
        )
    )
  );