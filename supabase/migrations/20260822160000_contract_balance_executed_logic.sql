/*
  Torre Forte — Saldo contratual baseado em EXECUTADO, não empenhado

  Regra de negócio:
  - Saldo do contrato = contratado − executado (teto real do contrato)
  - Saldo para execução = empenhado − executado − reservas (OS aprovadas pendentes)
  - NE incrementa empenhado; aprovação de orçamento reserva do pool sem inflar empenhado
  - Alertas críticos disparam quando executado cruza 85%/100% do contratado
*/

CREATE OR REPLACE FUNCTION contract_pending_approved_amount(p_contract_id uuid, p_exclude_os_id uuid DEFAULT NULL)
RETURNS numeric(15,2)
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(SUM(so.approved_value), 0)
  FROM service_orders so
  WHERE so.contract_id = p_contract_id
    AND so.status IN ('aguardando_liberacao', 'aprovada', 'em_execucao')
    AND so.approved_value > 0
    AND (p_exclude_os_id IS NULL OR so.id IS DISTINCT FROM p_exclude_os_id);
$$;

CREATE OR REPLACE FUNCTION notify_contract_limit_crossing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_threshold numeric := 85;
  v_old_pct numeric;
  v_new_pct numeric;
  v_label text;
  v_saldo numeric(15,2);
  v_title text;
  v_message text;
  v_type text := 'contrato_alerta';
BEGIN
  IF NEW.total_value IS NULL OR NEW.total_value <= 0 THEN
    RETURN NEW;
  END IF;

  v_old_pct := CASE
    WHEN OLD.total_value > 0 THEN (COALESCE(OLD.executed_value, 0) / OLD.total_value) * 100
    ELSE 0
  END;
  v_new_pct := (COALESCE(NEW.executed_value, 0) / NEW.total_value) * 100;
  v_saldo := GREATEST(NEW.total_value - COALESCE(NEW.executed_value, 0), 0);
  v_label := COALESCE(NULLIF(trim(NEW.contract_number), ''), NEW.id::text);

  IF v_old_pct < v_threshold AND v_new_pct >= v_threshold THEN
    v_title := 'Contrato próximo do limite';
    v_message := format(
      'O contrato %s atingiu %s%% do valor executado (limiar: %s%%). Saldo contratual: R$ %s.',
      v_label,
      to_char(v_new_pct, 'FM990D0'),
      to_char(v_threshold, 'FM990D0'),
      to_char(v_saldo, 'FM999G999G990D00')
    );

    INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
    SELECT
      p.id,
      v_type,
      v_title,
      v_message,
      'contracts',
      jsonb_build_object(
        'contract_id', NEW.id,
        'contract_number', NEW.contract_number,
        'pct_executed', round(v_new_pct::numeric, 2),
        'available_balance', v_saldo,
        'level', 'warning'
      )
    FROM profiles p
    WHERE p.role = 'gestor'
       OR (p.role = 'cliente' AND p.client_id = NEW.client_id);
  END IF;

  IF v_old_pct < 100 AND v_new_pct >= 100 THEN
    v_title := 'Contrato no limite';
    v_message := format(
      'O contrato %s esgotou o saldo contratual (%s%% executado).',
      v_label,
      to_char(v_new_pct, 'FM990D0')
    );

    INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
    SELECT
      p.id,
      v_type,
      v_title,
      v_message,
      'contracts',
      jsonb_build_object(
        'contract_id', NEW.id,
        'contract_number', NEW.contract_number,
        'pct_executed', round(v_new_pct::numeric, 2),
        'available_balance', v_saldo,
        'level', 'critical'
      )
    FROM profiles p
    WHERE p.role = 'gestor'
       OR (p.role = 'cliente' AND p.client_id = NEW.client_id);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_contract_limit_notification ON contracts;
CREATE TRIGGER trigger_contract_limit_notification
  AFTER UPDATE OF executed_value, total_value ON contracts
  FOR EACH ROW
  WHEN (
    OLD.executed_value IS DISTINCT FROM NEW.executed_value
    OR OLD.total_value IS DISTINCT FROM NEW.total_value
  )
  EXECUTE FUNCTION notify_contract_limit_crossing();

COMMENT ON FUNCTION notify_contract_limit_crossing() IS
  'Notifica gestores e clientes quando execução do contrato cruza 85% ou 100% do contratado';

CREATE OR REPLACE FUNCTION approve_budget(p_budget_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_budget budgets%ROWTYPE;
  v_contract_id uuid;
  v_os_client_id uuid;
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
  v_saldo_contrato := GREATEST(v_total - v_executed, 0);

  IF v_block AND v_saldo_exec < v_amount THEN
    RAISE EXCEPTION 'Este orçamento excede o saldo para execução em R$ %',
      to_char(v_amount - v_saldo_exec, 'FM999G999G990D00');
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
     v_saldo_exec, GREATEST(v_saldo_exec - v_amount, 0), v_user);

  RETURN jsonb_build_object(
    'success', true,
    'balance_before', v_saldo_exec,
    'balance_after', GREATEST(v_saldo_exec - v_amount, 0),
    'amount', v_amount
  );
END;
$$;

CREATE OR REPLACE FUNCTION reject_budget(p_budget_id uuid, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_budget budgets%ROWTYPE;
  v_contract_id uuid;
  v_os_client_id uuid;
  v_saldo_exec numeric(15,2);
  v_user uuid;
  v_role user_role;
  v_pending_count integer;
  v_amount numeric(15,2);
  v_committed numeric(15,2);
  v_executed numeric(15,2);
  v_pending numeric(15,2);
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
    SELECT COALESCE(committed_value, 0), COALESCE(executed_value, 0)
    INTO v_committed, v_executed
    FROM contracts WHERE id = v_contract_id FOR UPDATE;

    v_pending := contract_pending_approved_amount(v_contract_id, v_budget.service_order_id);
    v_saldo_exec := GREATEST(v_committed - v_executed - v_pending, 0);

    INSERT INTO financial_transactions
      (contract_id, budget_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by, notes)
    VALUES
      (v_contract_id, p_budget_id, v_budget.service_order_id, 'estorno_empenho', v_amount,
       v_saldo_exec, v_saldo_exec + v_amount, v_user, p_reason);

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

GRANT EXECUTE ON FUNCTION contract_pending_approved_amount(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION approve_budget(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION reject_budget(uuid, text) TO authenticated;
