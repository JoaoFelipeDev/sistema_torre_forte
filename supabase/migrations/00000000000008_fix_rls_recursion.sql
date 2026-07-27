/*
  Corrige recursão infinita entre RLS de service_orders e service_order_invites
*/

CREATE OR REPLACE FUNCTION credenciado_invited_to_os(p_os_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM service_order_invites
    WHERE service_order_id = p_os_id
      AND credenciado_id = get_user_credenciado_id()
  );
$$;

GRANT EXECUTE ON FUNCTION credenciado_invited_to_os(uuid) TO authenticated;

DROP POLICY IF EXISTS "service_orders_select" ON service_orders;
CREATE POLICY "service_orders_select" ON service_orders FOR SELECT TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
    OR credenciado_id = get_user_credenciado_id()
    OR credenciado_invited_to_os(id)
  );

DROP POLICY IF EXISTS "service_order_invites_select" ON service_order_invites;
CREATE POLICY "service_order_invites_select" ON service_order_invites FOR SELECT TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR credenciado_id = get_user_credenciado_id()
  );
