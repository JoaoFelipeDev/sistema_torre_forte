/*
  Torre Forte — Integração Plano Preventivo ↔ Ordem de Serviço
  - Vínculo OS → plano e orçamento aprovado
  - Horímetro/km previsto na abertura e real na conclusão
  - Regras de transição em_execucao / finalizada no backend
  - Recálculo automático do plano ao finalizar OS preventiva
*/

ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS preventive_plan_id uuid REFERENCES preventive_plans(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_budget_id uuid REFERENCES budgets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS meter_at_open numeric(12, 2),
  ADD COLUMN IF NOT EXISTS meter_at_completion numeric(12, 2),
  ADD COLUMN IF NOT EXISTS completion_due_date date;

CREATE INDEX IF NOT EXISTS idx_service_orders_preventive_plan
  ON service_orders(preventive_plan_id)
  WHERE preventive_plan_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_service_orders_approved_budget
  ON service_orders(approved_budget_id)
  WHERE approved_budget_id IS NOT NULL;

COMMENT ON COLUMN service_orders.preventive_plan_id IS 'Plano preventivo de origem (quando aplicável)';
COMMENT ON COLUMN service_orders.approved_budget_id IS 'Orçamento aprovado vinculado à OS';
COMMENT ON COLUMN service_orders.meter_at_open IS 'Km/horímetro previsto na abertura (planos km/horas)';
COMMENT ON COLUMN service_orders.meter_at_completion IS 'Km/horímetro real na conclusão';
COMMENT ON COLUMN service_orders.completion_due_date IS 'Data de referência na conclusão (planos por calendário)';

-- Backfill orçamento aprovado em OS já em execução/concluídas
UPDATE service_orders so
SET approved_budget_id = sub.id
FROM (
  SELECT DISTINCT ON (b.service_order_id) b.service_order_id, b.id
  FROM budgets b
  WHERE b.status = 'aprovado'
  ORDER BY b.service_order_id, b.reviewed_at DESC NULLS LAST, b.created_at DESC
) sub
WHERE so.id = sub.service_order_id
  AND so.approved_budget_id IS NULL
  AND so.status IN ('aprovada', 'aguardando_liberacao', 'em_execucao', 'finalizada', 'faturada', 'paga');

-- approve_budget: gravar approved_budget_id na OS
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

CREATE OR REPLACE FUNCTION enforce_service_order_status_rules()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_plan preventive_plans%ROWTYPE;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  -- Em Execução: exige orçamento aprovado e transição a partir de Aprovada
  IF NEW.status = 'em_execucao' THEN
    IF OLD.status IS DISTINCT FROM 'aprovada' THEN
      RAISE EXCEPTION 'OS só pode ir para Em Execução a partir do status Aprovada (após approve_budget e liberação, se aplicável)';
    END IF;
    IF NEW.approved_budget_id IS NULL THEN
      RAISE EXCEPTION 'OS só pode ir para Em Execução após aprovação de orçamento (approved_budget_id ausente)';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM budgets b
      WHERE b.id = NEW.approved_budget_id
        AND b.service_order_id = NEW.id
        AND b.status = 'aprovado'
    ) THEN
      RAISE EXCEPTION 'Orçamento aprovado vinculado à OS não encontrado ou inválido';
    END IF;
  END IF;

  -- Finalizada: exige Em Execução; se vinculada a plano, exige leitura real
  IF NEW.status = 'finalizada' THEN
    IF OLD.status IS DISTINCT FROM 'em_execucao' THEN
      RAISE EXCEPTION 'OS só pode ser finalizada a partir do status Em Execução';
    END IF;

    IF NEW.preventive_plan_id IS NOT NULL THEN
      SELECT * INTO v_plan FROM preventive_plans WHERE id = NEW.preventive_plan_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Plano preventivo vinculado não encontrado';
      END IF;

      IF v_plan.interval_type IN ('km', 'horas') THEN
        IF NEW.meter_at_completion IS NULL THEN
          RAISE EXCEPTION 'Informe o km/horímetro real na conclusão da OS preventiva';
        END IF;
        IF NEW.meter_at_open IS NOT NULL AND NEW.meter_at_completion < NEW.meter_at_open THEN
          RAISE EXCEPTION 'Km/horímetro na conclusão (%) não pode ser menor que o previsto na abertura (%)',
            NEW.meter_at_completion, NEW.meter_at_open;
        END IF;
      ELSIF v_plan.interval_type = 'dias' THEN
        IF NEW.completion_due_date IS NULL THEN
          RAISE EXCEPTION 'Informe a data de conclusão da manutenção preventiva';
        END IF;
      END IF;
    END IF;

    IF NEW.finished_at IS NULL THEN
      NEW.finished_at := now();
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION sync_preventive_plan_on_os_finalized()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_plan preventive_plans%ROWTYPE;
  v_last_done_date date;
BEGIN
  IF NEW.status IS DISTINCT FROM 'finalizada' OR OLD.status = 'finalizada' THEN
    RETURN NEW;
  END IF;

  IF NEW.preventive_plan_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_plan FROM preventive_plans WHERE id = NEW.preventive_plan_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF v_plan.interval_type = 'dias' THEN
    v_last_done_date := COALESCE(NEW.completion_due_date, (NEW.finished_at AT TIME ZONE 'UTC')::date);
    UPDATE preventive_plans
    SET last_done_date = v_last_done_date,
        last_done_value = NULL,
        next_due_date = v_last_done_date + v_plan.interval_value,
        next_due_value = NULL,
        updated_at = now()
    WHERE id = NEW.preventive_plan_id;
  ELSE
    UPDATE preventive_plans
    SET last_done_value = ROUND(NEW.meter_at_completion)::integer,
        last_done_date = NULL,
        next_due_value = ROUND(NEW.meter_at_completion)::integer + v_plan.interval_value,
        next_due_date = NULL,
        updated_at = now()
    WHERE id = NEW.preventive_plan_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_enforce_service_order_status ON service_orders;
CREATE TRIGGER trigger_enforce_service_order_status
  BEFORE UPDATE OF status, meter_at_completion, completion_due_date, approved_budget_id ON service_orders
  FOR EACH ROW
  EXECUTE FUNCTION enforce_service_order_status_rules();

DROP TRIGGER IF EXISTS trigger_sync_preventive_plan_on_os_finalized ON service_orders;
CREATE TRIGGER trigger_sync_preventive_plan_on_os_finalized
  AFTER UPDATE OF status ON service_orders
  FOR EACH ROW
  EXECUTE FUNCTION sync_preventive_plan_on_os_finalized();
