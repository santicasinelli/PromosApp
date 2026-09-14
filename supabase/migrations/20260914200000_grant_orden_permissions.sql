-- Permitir que los vendedores creen órdenes para sus propios comercios
GRANT INSERT, UPDATE ON TABLE orden TO authenticated;
GRANT INSERT ON TABLE orden_item TO authenticated;

-- Políticas RLS para orden
CREATE POLICY "Vendedores pueden crear sus propias órdenes"
ON orden FOR INSERT
TO authenticated
WITH CHECK (id_vendedor = auth.uid());

CREATE POLICY "Vendedores pueden ver sus propias órdenes"
ON orden FOR SELECT
TO authenticated
USING (id_vendedor = auth.uid());

CREATE POLICY "Vendedores pueden actualizar sus propias órdenes"
ON orden FOR UPDATE
TO authenticated
USING (id_vendedor = auth.uid())
WITH CHECK (id_vendedor = auth.uid());

-- Políticas RLS para orden_item
CREATE POLICY "Vendedores pueden agregar items a sus propias órdenes"
ON orden_item FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM orden 
    WHERE orden.id = orden_item.id_orden 
    AND orden.id_vendedor = auth.uid()
  )
);

CREATE POLICY "Vendedores pueden ver items de sus propias órdenes"
ON orden_item FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM orden 
    WHERE orden.id = orden_item.id_orden 
    AND orden.id_vendedor = auth.uid()
  )
);
