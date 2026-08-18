-- Estorno de empenho usa o mesmo líquido da aprovação (desconto contratual)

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
  v_amount numeric(15,2);
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado'; END IF;

  v_role := get_user_role();

  SELECT * INTO v_budget FROM budgets WHERE id = p_budget_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Orçamento não encontrado'; END IF;

  v_amount := budget_net_value(v_budget);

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

    UPDATE contracts SET committed_value = GREATEST(0, committed_value - v_amount), updated_at = now()
    WHERE id = v_contract_id;

    INSERT INTO financial_transactions
      (contract_id, budget_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by, notes)
    VALUES
      (v_contract_id, p_budget_id, v_budget.service_order_id, 'estorno_empenho', v_amount,
       v_saldo, v_saldo + v_amount, v_user, p_reason);

    UPDATE service_orders
    SET status = 'aguardando_orcamento', credenciado_id = NULL, approved_value = 0, approved_at = NULL,
        approved_budget_id = NULL, updated_at = now()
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

GRANT EXECUTE ON FUNCTION reject_budget(uuid, text) TO authenticated;
