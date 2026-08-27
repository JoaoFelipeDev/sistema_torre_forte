/*
  Corrige approve_budget quando há saldo contratual mas pool de NE (empenhado) está zerado.

  Cenário: contrato com serviços já executados antes de NE formal, ou sem NE cadastrada.
  O cliente via saldo contratual (contratado − executado − reservas), mas a RPC bloqueava
  porque committed_value = 0.

  Regra:
  - Com empenho (NE): saldo para aprovar = empenhado − executado − reservas
  - Sem empenho: saldo para aprovar = contratado − executado − reservas
  - Sempre respeita o teto contratual (segunda validação existente)
*/

CREATE OR REPLACE FUNCTION approve_budget(p_budget_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_budget budgets%ROWTYPE;
  v_contract_id uuid;
  v_os_client_id uuid;
  v_saldo_aprovacao numeric(15,2);
  v_saldo_exec numeric(15,2);
  v_saldo_contrato numeric(15,2);
  v_pending numeric(15,2);
  v_block boolean;
  v_user uuid;
  v_role user_role;
  v_amount numeric(15,2);
  v_executed numeric(15,2);
  v_committed numeric(15,2);
  v_total numeric(15,2);
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado'; END IF;

  v_role := get_user_role();
  IF v_role NOT IN ('gestor', 'cliente') THEN
    RAISE EXCEPTION 'Apenas gestores ou clientes podem aprovar orçamentos';
  END IF;

  SELECT * INTO v_budget FROM budgets WHERE id = p_budget_id FOR UPDATE;
  IF NOT FOUND OR v_budget.status != 'pendente' THEN
    RAISE EXCEPTION 'Orçamento não encontrado ou já processado';
  END IF;

  v_amount := budget_net_value(v_budget);

  SELECT so.contract_id, so.client_id
  INTO v_contract_id, v_os_client_id
  FROM service_orders so WHERE so.id = v_budget.service_order_id;

  IF v_role = 'cliente' AND v_os_client_id IS DISTINCT FROM get_user_client_id() THEN
    RAISE EXCEPTION 'Você não pode aprovar orçamentos de outro cliente';
  END IF;

  SELECT
    COALESCE(committed_value, 0),
    COALESCE(executed_value, 0),
    total_value,
    block_overdraft
  INTO v_committed, v_executed, v_total, v_block
  FROM contracts WHERE id = v_contract_id FOR UPDATE;

  v_pending := contract_pending_approved_amount(v_contract_id, v_budget.service_order_id);
  v_saldo_exec := GREATEST(v_committed - v_executed - v_pending, 0);
  v_saldo_contrato := GREATEST(v_total - v_executed - v_pending, 0);

  v_saldo_aprovacao := CASE
    WHEN v_committed > 0 THEN v_saldo_exec
    ELSE v_saldo_contrato
  END;

  IF v_block AND v_saldo_aprovacao < v_amount THEN
    RAISE EXCEPTION 'Este orçamento excede o saldo para execução em R$ %',
      to_char(v_amount - v_saldo_aprovacao, 'FM999G999G990D00');
  END IF;

  IF v_block AND (v_executed + v_pending + v_amount) > v_total THEN
    RAISE EXCEPTION 'Este orçamento excede o saldo contratual em R$ %',
      to_char((v_executed + v_pending + v_amount) - v_total, 'FM999G999G990D00');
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

  UPDATE service_orders
  SET credenciado_id = v_budget.credenciado_id,
      approved_value = v_amount,
      approved_budget_id = p_budget_id,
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
    (v_contract_id, p_budget_id, v_budget.service_order_id, 'empenho', v_amount,
     v_saldo_aprovacao, GREATEST(v_saldo_aprovacao - v_amount, 0), v_user);

  RETURN jsonb_build_object(
    'success', true,
    'balance_before', v_saldo_aprovacao,
    'balance_after', GREATEST(v_saldo_aprovacao - v_amount, 0),
    'amount', v_amount
  );
END;
$$;

GRANT EXECUTE ON FUNCTION approve_budget(uuid) TO authenticated;
