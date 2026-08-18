/*
  Credenciado convidado via "Direcionar cotação" precisa LER a OS.

  Uma migration posterior (schema inicial 20260629) recriou service_orders_select
  sem credenciado_invited_to_os(id). Resultado: notificação chega, mas a OS não
  aparece na lista e o clique no sininho não abre nada.

  Também libera cliente/ativo da OS convidada (nome do cliente, embarcação, etc.).
*/

CREATE OR REPLACE FUNCTION credenciado_invited_to_os(p_os_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM service_order_invites
    WHERE service_order_id = p_os_id
      AND credenciado_id = get_user_credenciado_id()
  );
$$;

GRANT EXECUTE ON FUNCTION credenciado_invited_to_os(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION credenciado_linked_to_client(p_client_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT get_user_credenciado_id() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM service_orders so
      WHERE so.client_id = p_client_id
        AND (
          so.credenciado_id = get_user_credenciado_id()
          OR EXISTS (
            SELECT 1 FROM service_order_invites i
            WHERE i.service_order_id = so.id
              AND i.credenciado_id = get_user_credenciado_id()
          )
        )
    );
$$;

CREATE OR REPLACE FUNCTION credenciado_linked_to_vehicle(p_vehicle_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT get_user_credenciado_id() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM service_orders so
      WHERE so.vehicle_id = p_vehicle_id
        AND (
          so.credenciado_id = get_user_credenciado_id()
          OR EXISTS (
            SELECT 1 FROM service_order_invites i
            WHERE i.service_order_id = so.id
              AND i.credenciado_id = get_user_credenciado_id()
          )
        )
    );
$$;

CREATE OR REPLACE FUNCTION credenciado_linked_to_vessel(p_vessel_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT get_user_credenciado_id() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM service_orders so
      WHERE so.vessel_id = p_vessel_id
        AND (
          so.credenciado_id = get_user_credenciado_id()
          OR EXISTS (
            SELECT 1 FROM service_order_invites i
            WHERE i.service_order_id = so.id
              AND i.credenciado_id = get_user_credenciado_id()
          )
        )
    );
$$;

GRANT EXECUTE ON FUNCTION credenciado_linked_to_client(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION credenciado_linked_to_vehicle(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION credenciado_linked_to_vessel(uuid) TO authenticated;

DROP POLICY IF EXISTS "service_orders_select" ON service_orders;
CREATE POLICY "service_orders_select" ON service_orders FOR SELECT TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
    OR credenciado_id = get_user_credenciado_id()
    OR credenciado_invited_to_os(id)
  );

DROP POLICY IF EXISTS "clients_select" ON clients;
CREATE POLICY "clients_select" ON clients FOR SELECT TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR id = get_user_client_id()
    OR credenciado_linked_to_client(id)
  );

DROP POLICY IF EXISTS "vehicles_select" ON vehicles;
CREATE POLICY "vehicles_select" ON vehicles FOR SELECT TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
    OR credenciado_linked_to_vehicle(id)
  );

DROP POLICY IF EXISTS "vessels_select" ON vessels;
CREATE POLICY "vessels_select" ON vessels FOR SELECT TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
    OR credenciado_linked_to_vessel(id)
  );

DO $$ BEGIN
  IF to_regclass('public.vessel_engines') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "vessel_engines_select" ON vessel_engines';
    EXECUTE $p$
      CREATE POLICY "vessel_engines_select" ON vessel_engines FOR SELECT TO authenticated
        USING (
          EXISTS (
            SELECT 1 FROM vessels v
            WHERE v.id = vessel_engines.vessel_id
              AND (
                get_user_role() = 'gestor'
                OR v.client_id = get_user_client_id()
                OR credenciado_linked_to_vessel(v.id)
              )
          )
        )
    $p$;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION user_can_access_vehicle_photo(p_vehicle_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    get_user_role() = 'gestor'
    OR EXISTS (
      SELECT 1 FROM vehicles v
      WHERE v.id = p_vehicle_id AND v.client_id = get_user_client_id()
    )
    OR credenciado_linked_to_vehicle(p_vehicle_id);
$$;

CREATE OR REPLACE FUNCTION user_can_access_vessel_photo(p_vessel_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    get_user_role() = 'gestor'
    OR EXISTS (
      SELECT 1 FROM vessels v
      WHERE v.id = p_vessel_id AND v.client_id = get_user_client_id()
    )
    OR credenciado_linked_to_vessel(p_vessel_id);
$$;

GRANT EXECUTE ON FUNCTION user_can_access_vehicle_photo(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION user_can_access_vessel_photo(uuid) TO authenticated;
