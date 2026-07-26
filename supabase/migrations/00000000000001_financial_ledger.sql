/*
  Torre Forte — Módulo financeiro: ledger, saldo derivado, aprovação atômica
  Execute após o baseline schema.
*/

-- Colunas derivadas e configuração no contrato
ALTER TABLE contracts
  ADD COLUMN IF NOT EXISTS available_balance numeric(15,2)
    GENERATED ALWAYS AS (total_value - committed_value) STORED;

ALTER TABLE contracts
  ADD COLUMN IF NOT EXISTS block_overdraft boolean NOT NULL DEFAULT true;

-- Enum de tipos de movimentação
DO $$ BEGIN
  CREATE TYPE financial_transaction_type AS ENUM (
    'empenho', 'estorno_empenho', 'execucao', 'faturamento', 'pagamento', 'cancelamento'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Livro-razão imutável
CREATE TABLE IF NOT EXISTS financial_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES contracts(id) ON DELETE RESTRICT,
  budget_id uuid REFERENCES budgets(id) ON DELETE SET NULL,
  service_order_id uuid REFERENCES service_orders(id) ON DELETE SET NULL,
  transaction_type financial_transaction_type NOT NULL,
  amount numeric(15,2) NOT NULL,
  balance_before numeric(15,2) NOT NULL,
  balance_after numeric(15,2) NOT NULL,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE financial_transactions ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_financial_transactions_contract_id ON financial_transactions(contract_id);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_created_at ON financial_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_budget_id ON financial_transactions(budget_id);

-- RLS: gestor vê tudo, cliente vê do seu contrato, credenciado não vê
DROP POLICY IF EXISTS "financial_transactions_select" ON financial_transactions;
CREATE POLICY "financial_transactions_select" ON financial_transactions FOR SELECT TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR EXISTS (
      SELECT 1 FROM contracts c
      WHERE c.id = financial_transactions.contract_id
      AND c.client_id = get_user_client_id()
    )
  );

DROP POLICY IF EXISTS "financial_transactions_insert" ON financial_transactions;
CREATE POLICY "financial_transactions_insert" ON financial_transactions FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

-- Remover triggers antigos (substituídos por RPC + novos triggers de OS)
DROP TRIGGER IF EXISTS trigger_budget_approval ON budgets;
DROP TRIGGER IF EXISTS trigger_os_finish ON service_orders;
DROP FUNCTION IF EXISTS update_contract_on_budget_approval();
DROP FUNCTION IF EXISTS update_contract_on_os_finish();

-- Aprovação atômica de orçamento
CREATE OR REPLACE FUNCTION approve_budget(p_budget_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_budget budgets%ROWTYPE;
  v_contract_id uuid;
  v_saldo numeric(15,2);
  v_block boolean;
  v_user uuid;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() != 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestores podem aprovar orçamentos';
  END IF;

  SELECT * INTO v_budget FROM budgets WHERE id = p_budget_id FOR UPDATE;
  IF NOT FOUND OR v_budget.status != 'pendente' THEN
    RAISE EXCEPTION 'Orçamento não encontrado ou já processado';
  END IF;

  SELECT so.contract_id INTO v_contract_id
  FROM service_orders so WHERE so.id = v_budget.service_order_id;

  SELECT (total_value - committed_value), block_overdraft
  INTO v_saldo, v_block
  FROM contracts WHERE id = v_contract_id FOR UPDATE;

  IF v_block AND v_saldo < v_budget.total_value THEN
    RAISE EXCEPTION 'Este orçamento excede o saldo disponível em R$ %', to_char(v_saldo - v_budget.total_value, 'FM999G999G990D00');
  END IF;

  UPDATE budgets
  SET status = 'aprovado', reviewed_at = now(), reviewed_by = v_user, updated_at = now()
  WHERE id = p_budget_id;

  UPDATE contracts
  SET committed_value = committed_value + v_budget.total_value, updated_at = now()
  WHERE id = v_contract_id;

  UPDATE service_orders
  SET approved_value = v_budget.total_value, approved_at = now(), status = 'aprovada', updated_at = now()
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

-- Reprovação de orçamento
CREATE OR REPLACE FUNCTION reject_budget(p_budget_id uuid, p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_budget budgets%ROWTYPE;
  v_contract_id uuid;
  v_saldo numeric(15,2);
  v_user uuid;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado'; END IF;
  IF get_user_role() != 'gestor' THEN RAISE EXCEPTION 'Apenas gestores podem reprovar orçamentos'; END IF;

  SELECT * INTO v_budget FROM budgets WHERE id = p_budget_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Orçamento não encontrado'; END IF;

  IF v_budget.status = 'aprovado' THEN
    SELECT so.contract_id INTO v_contract_id FROM service_orders so WHERE so.id = v_budget.service_order_id;
    SELECT (total_value - committed_value) INTO v_saldo FROM contracts WHERE id = v_contract_id FOR UPDATE;

    UPDATE contracts SET committed_value = GREATEST(0, committed_value - v_budget.total_value), updated_at = now()
    WHERE id = v_contract_id;

    INSERT INTO financial_transactions
      (contract_id, budget_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by, notes)
    VALUES
      (v_contract_id, p_budget_id, v_budget.service_order_id, 'estorno_empenho', v_budget.total_value,
       v_saldo, v_saldo + v_budget.total_value, v_user, p_reason);
  END IF;

  UPDATE budgets
  SET status = 'reprovado', rejection_reason = p_reason, reviewed_at = now(), reviewed_by = v_user, updated_at = now()
  WHERE id = p_budget_id;

  UPDATE service_orders
  SET status = 'aguardando_orcamento', updated_at = now()
  WHERE id = v_budget.service_order_id AND status IN ('aguardando_aprovacao', 'aprovada');
END;
$$;

-- Trigger: transições de OS (executado, faturado, pago) com ledger
CREATE OR REPLACE FUNCTION handle_os_financial_transition()
RETURNS TRIGGER AS $$
DECLARE
  v_saldo numeric(15,2);
  v_valor numeric(15,2);
  v_user uuid;
BEGIN
  v_user := auth.uid();
  v_valor := COALESCE(NEW.approved_value, 0);
  IF v_valor <= 0 THEN RETURN NEW; END IF;

  IF NEW.status = 'finalizada' AND OLD.status IS DISTINCT FROM 'finalizada' THEN
    SELECT (total_value - committed_value) INTO v_saldo FROM contracts WHERE id = NEW.contract_id FOR UPDATE;
    UPDATE contracts SET executed_value = executed_value + v_valor, updated_at = now() WHERE id = NEW.contract_id;
    IF v_user IS NOT NULL THEN
      INSERT INTO financial_transactions
        (contract_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by)
      VALUES (NEW.contract_id, NEW.id, 'execucao', v_valor, v_saldo, v_saldo, v_user);
    END IF;
    NEW.finished_at := COALESCE(NEW.finished_at, now());
  END IF;

  IF NEW.status = 'faturada' AND OLD.status IS DISTINCT FROM 'faturada' THEN
    UPDATE contracts SET invoiced_value = invoiced_value + v_valor, updated_at = now() WHERE id = NEW.contract_id;
    IF v_user IS NOT NULL THEN
      SELECT (total_value - committed_value) INTO v_saldo FROM contracts WHERE id = NEW.contract_id;
      INSERT INTO financial_transactions
        (contract_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by)
      VALUES (NEW.contract_id, NEW.id, 'faturamento', v_valor, v_saldo, v_saldo, v_user);
    END IF;
    NEW.invoiced_at := COALESCE(NEW.invoiced_at, now());
  END IF;

  IF NEW.status = 'paga' AND OLD.status IS DISTINCT FROM 'paga' THEN
    UPDATE contracts SET paid_value = paid_value + v_valor, updated_at = now() WHERE id = NEW.contract_id;
    IF v_user IS NOT NULL THEN
      SELECT (total_value - committed_value) INTO v_saldo FROM contracts WHERE id = NEW.contract_id;
      INSERT INTO financial_transactions
        (contract_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by)
      VALUES (NEW.contract_id, NEW.id, 'pagamento', v_valor, v_saldo, v_saldo, v_user);
    END IF;
    NEW.paid_at := COALESCE(NEW.paid_at, now());
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_os_financial ON service_orders;
CREATE TRIGGER trigger_os_financial
  BEFORE UPDATE ON service_orders
  FOR EACH ROW EXECUTE FUNCTION handle_os_financial_transition();

-- Grant execute on RPCs to authenticated users
GRANT EXECUTE ON FUNCTION approve_budget(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION reject_budget(uuid, text) TO authenticated;
