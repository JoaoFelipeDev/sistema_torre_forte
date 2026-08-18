/*
  Direcionar cotação usa upsert em service_order_invites.
  Havia INSERT/SELECT/DELETE para gestor, mas não UPDATE.
  O upsert (ON CONFLICT DO UPDATE) cai na política de UPDATE e o Postgres
  recusa com: new row violates row-level security policy (USING expression).

  Também expõe RPC SECURITY DEFINER para gravar convite + status de forma atômica.
*/

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE service_order_invites TO authenticated;

DROP POLICY IF EXISTS "service_order_invites_insert" ON service_order_invites;
CREATE POLICY "service_order_invites_insert" ON service_order_invites
  FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "service_order_invites_update" ON service_order_invites;
CREATE POLICY "service_order_invites_update" ON service_order_invites
  FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor')
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "service_order_invites_delete" ON service_order_invites;
CREATE POLICY "service_order_invites_delete" ON service_order_invites
  FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "service_order_invites_select" ON service_order_invites;
CREATE POLICY "service_order_invites_select" ON service_order_invites
  FOR SELECT TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR credenciado_id = get_user_credenciado_id()
  );

CREATE OR REPLACE FUNCTION forward_os_quotes(
  p_service_order_id uuid,
  p_credenciado_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cred uuid;
  v_status os_status;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() IS DISTINCT FROM 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestores podem direcionar cotação';
  END IF;

  IF p_credenciado_ids IS NULL OR cardinality(p_credenciado_ids) = 0 THEN
    RAISE EXCEPTION 'Selecione ao menos um credenciado';
  END IF;

  SELECT status INTO v_status
  FROM service_orders
  WHERE id = p_service_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'OS não encontrada';
  END IF;

  IF v_status NOT IN ('aberta', 'em_analise', 'aguardando_orcamento') THEN
    RAISE EXCEPTION 'OS não está aberta para cotação (status: %)', v_status;
  END IF;

  UPDATE service_orders
  SET status = 'aguardando_orcamento',
      updated_at = now()
  WHERE id = p_service_order_id;

  FOREACH v_cred IN ARRAY p_credenciado_ids
  LOOP
    IF NOT EXISTS (SELECT 1 FROM credenciados WHERE id = v_cred) THEN
      RAISE EXCEPTION 'Credenciado inválido';
    END IF;

    INSERT INTO service_order_invites (service_order_id, credenciado_id, invited_by)
    VALUES (p_service_order_id, v_cred, auth.uid())
    ON CONFLICT (service_order_id, credenciado_id) DO UPDATE
      SET invited_at = now(),
          invited_by = EXCLUDED.invited_by;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION forward_os_quotes(uuid, uuid[]) TO authenticated;
