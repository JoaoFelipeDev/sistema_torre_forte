/*
  Torre Forte — Aprovação de orçamento pelo cliente (modelo licitação)
  - Convites de cotação para múltiplos credenciados
  - Cliente escolhe a melhor proposta; demais são reprovadas automaticamente
*/

-- Convites para cotação (licitação)
CREATE TABLE IF NOT EXISTS service_order_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  credenciado_id uuid NOT NULL REFERENCES credenciados(id) ON DELETE CASCADE,
  invited_at timestamptz NOT NULL DEFAULT now(),
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (service_order_id, credenciado_id)
);

CREATE INDEX IF NOT EXISTS idx_service_order_invites_os ON service_order_invites(service_order_id);
CREATE INDEX IF NOT EXISTS idx_service_order_invites_cred ON service_order_invites(credenciado_id);

ALTER TABLE service_order_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_order_invites_insert" ON service_order_invites;
CREATE POLICY "service_order_invites_insert" ON service_order_invites FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "service_order_invites_delete" ON service_order_invites;
CREATE POLICY "service_order_invites_delete" ON service_order_invites FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

-- Credenciado vê OS convidadas para cotação (função evita recursão RLS com invites)
CREATE OR REPLACE FUNCTION credenciado_invited_to_os(p_os_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM service_order_invites
    WHERE service_order_id = p_os_id
      AND credenciado_id = get_user_credenciado_id()
  );
$$;

GRANT EXECUTE ON FUNCTION credenciado_invited_to_os(uuid) TO authenticated;

DROP POLICY IF EXISTS "service_order_invites_select" ON service_order_invites;
CREATE POLICY "service_order_invites_select" ON service_order_invites FOR SELECT TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR credenciado_id = get_user_credenciado_id()
  );

DROP POLICY IF EXISTS "service_orders_select" ON service_orders;
CREATE POLICY "service_orders_select" ON service_orders FOR SELECT TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
    OR credenciado_id = get_user_credenciado_id()
    OR credenciado_invited_to_os(id)
  );

CREATE OR REPLACE FUNCTION approve_budget(p_budget_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_budget budgets%ROWTYPE;
  v_contract_id uuid;
  v_os_client_id uuid;
  v_saldo numeric(15,2);
  v_block boolean;
  v_user uuid;
  v_role user_role;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  v_role := get_user_role();
  IF v_role NOT IN ('gestor', 'cliente') THEN
    RAISE EXCEPTION 'Apenas gestores ou clientes podem aprovar orçamentos';
  END IF;

  SELECT * INTO v_budget FROM budgets WHERE id = p_budget_id FOR UPDATE;
  IF NOT FOUND OR v_budget.status != 'pendente' THEN
    RAISE EXCEPTION 'Orçamento não encontrado ou já processado';
  END IF;

  SELECT so.contract_id, so.client_id
  INTO v_contract_id, v_os_client_id
  FROM service_orders so WHERE so.id = v_budget.service_order_id;

  IF v_role = 'cliente' AND v_os_client_id IS DISTINCT FROM get_user_client_id() THEN
    RAISE EXCEPTION 'Você não pode aprovar orçamentos de outro cliente';
  END IF;

  SELECT (total_value - committed_value), block_overdraft
  INTO v_saldo, v_block
  FROM contracts WHERE id = v_contract_id FOR UPDATE;

  IF v_block AND v_saldo < v_budget.total_value THEN
    RAISE EXCEPTION 'Este orçamento excede o saldo disponível em R$ %', to_char(v_saldo - v_budget.total_value, 'FM999G999G990D00');
  END IF;

  UPDATE budgets
  SET status = 'aprovado', reviewed_at = now(), reviewed_by = v_user, updated_at = now()
  WHERE id = p_budget_id;

  -- Reprova demais propostas pendentes da mesma OS (licitação)
  UPDATE budgets
  SET status = 'reprovado',
      rejection_reason = 'Outra proposta foi escolhida pelo cliente',
      reviewed_at = now(),
      reviewed_by = v_user,
      updated_at = now()
  WHERE service_order_id = v_budget.service_order_id
    AND id != p_budget_id
    AND status = 'pendente';

  UPDATE contracts
  SET committed_value = committed_value + v_budget.total_value, updated_at = now()
  WHERE id = v_contract_id;

  UPDATE service_orders
  SET credenciado_id = v_budget.credenciado_id,
      approved_value = v_budget.total_value,
      approved_at = now(),
      status = 'aprovada',
      updated_at = now()
  WHERE id = v_budget.service_order_id;

  INSERT INTO financial_transactions
    (contract_id, budget_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by)
  VALUES
    (v_contract_id, p_budget_id, v_budget.service_order_id, 'empenho', v_budget.total_value,
     v_saldo, v_saldo - v_budget.total_value, v_user);

  RETURN jsonb_build_object(
    'success', true,
    'balance_before', v_saldo,
    'balance_after', v_saldo - v_budget.total_value,
    'amount', v_budget.total_value
  );
END;
$$;

CREATE OR REPLACE FUNCTION reject_budget(p_budget_id uuid, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_budget budgets%ROWTYPE;
  v_contract_id uuid;
  v_os_client_id uuid;
  v_saldo numeric(15,2);
  v_user uuid;
  v_role user_role;
  v_pending_count integer;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado'; END IF;

  v_role := get_user_role();

  SELECT * INTO v_budget FROM budgets WHERE id = p_budget_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Orçamento não encontrado'; END IF;

  SELECT so.contract_id, so.client_id INTO v_contract_id, v_os_client_id
  FROM service_orders so WHERE so.id = v_budget.service_order_id;

  IF v_role = 'cliente' THEN
    IF v_os_client_id IS DISTINCT FROM get_user_client_id() THEN
      RAISE EXCEPTION 'Você não pode reprovar orçamentos de outro cliente';
    END IF;
    IF v_budget.status = 'aprovado' THEN
      RAISE EXCEPTION 'Orçamentos aprovados só podem ser estornados pelo gestor';
    END IF;
  ELSIF v_role != 'gestor' THEN
    RAISE EXCEPTION 'Sem permissão para reprovar orçamentos';
  END IF;

  IF v_budget.status = 'aprovado' AND v_role = 'gestor' THEN
    SELECT (total_value - committed_value) INTO v_saldo FROM contracts WHERE id = v_contract_id FOR UPDATE;

    UPDATE contracts SET committed_value = GREATEST(0, committed_value - v_budget.total_value), updated_at = now()
    WHERE id = v_contract_id;

    INSERT INTO financial_transactions
      (contract_id, budget_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by, notes)
    VALUES
      (v_contract_id, p_budget_id, v_budget.service_order_id, 'estorno_empenho', v_budget.total_value,
       v_saldo, v_saldo + v_budget.total_value, v_user, p_reason);

    UPDATE service_orders
    SET status = 'aguardando_orcamento', credenciado_id = NULL, approved_value = 0, approved_at = NULL, updated_at = now()
    WHERE id = v_budget.service_order_id;
  END IF;

  UPDATE budgets
  SET status = 'reprovado', rejection_reason = p_reason, reviewed_at = now(), reviewed_by = v_user, updated_at = now()
  WHERE id = p_budget_id;

  IF v_budget.status = 'pendente' THEN
    SELECT count(*) INTO v_pending_count
    FROM budgets WHERE service_order_id = v_budget.service_order_id AND status = 'pendente';

    IF v_pending_count = 0 THEN
      UPDATE service_orders
      SET status = 'aguardando_orcamento', updated_at = now()
      WHERE id = v_budget.service_order_id AND status = 'aguardando_aprovacao';
    END IF;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION approve_budget(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION reject_budget(uuid, text) TO authenticated;
