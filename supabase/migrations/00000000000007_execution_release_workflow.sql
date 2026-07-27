/*
  Torre Forte — Fluxo 3: após escolha do cliente, gestor libera execução com prazo
*/

ALTER TYPE os_status ADD VALUE IF NOT EXISTS 'aguardando_liberacao';

ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS execution_deadline timestamptz,
  ADD COLUMN IF NOT EXISTS released_at timestamptz,
  ADD COLUMN IF NOT EXISTS released_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision;

-- Cliente escolhe proposta → aguarda gestor liberar (não vai direto para aprovada)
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
      status = CASE WHEN v_role = 'cliente' THEN 'aguardando_liberacao'::os_status ELSE 'aprovada'::os_status END,
      execution_deadline = NULL,
      released_at = NULL,
      released_by = NULL,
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

-- Gestor notifica credenciado e define prazo de execução
CREATE OR REPLACE FUNCTION release_service_order(
  p_service_order_id uuid,
  p_execution_deadline timestamptz,
  p_notes text DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_os service_orders%ROWTYPE;
BEGIN
  IF get_user_role() != 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestores podem liberar execução';
  END IF;

  IF p_execution_deadline IS NULL OR p_execution_deadline <= now() THEN
    RAISE EXCEPTION 'Informe um prazo de execução futuro';
  END IF;

  SELECT * INTO v_os FROM service_orders WHERE id = p_service_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ordem de serviço não encontrada';
  END IF;

  IF v_os.status != 'aguardando_liberacao' THEN
    RAISE EXCEPTION 'Esta OS não está aguardando liberação';
  END IF;

  IF v_os.credenciado_id IS NULL THEN
    RAISE EXCEPTION 'OS sem credenciado vencedor';
  END IF;

  UPDATE service_orders
  SET status = 'aprovada',
      execution_deadline = p_execution_deadline,
      released_at = now(),
      released_by = auth.uid(),
      notes = CASE WHEN p_notes IS NOT NULL AND trim(p_notes) != '' THEN trim(p_notes) ELSE notes END,
      updated_at = now()
  WHERE id = p_service_order_id;
END;
$$;

GRANT EXECUTE ON FUNCTION release_service_order(uuid, timestamptz, text) TO authenticated;
