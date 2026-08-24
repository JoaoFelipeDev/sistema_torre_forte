/*
  Corrige contadores financeiros duplicados e torna triggers idempotentes.
  - executed/invoiced/paid: recalculados a partir das OS (fonte de verdade)
  - committed: recalculado apenas das Notas de Empenho (NE)
  - evita contagem dupla na transição finalizada/faturada/paga
*/

CREATE OR REPLACE FUNCTION recalculate_contract_financials(p_contract_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contract contracts%ROWTYPE;
  v_executed numeric(15,2);
  v_invoiced numeric(15,2);
  v_paid numeric(15,2);
  v_committed numeric(15,2);
  v_fixed integer := 0;
BEGIN
  FOR v_contract IN
    SELECT * FROM contracts
    WHERE p_contract_id IS NULL OR id = p_contract_id
  LOOP
    SELECT COALESCE(SUM(approved_value), 0) INTO v_executed
    FROM service_orders
    WHERE contract_id = v_contract.id
      AND status IN ('finalizada', 'faturada', 'paga');

    SELECT COALESCE(SUM(approved_value), 0) INTO v_invoiced
    FROM service_orders
    WHERE contract_id = v_contract.id
      AND status IN ('faturada', 'paga');

    SELECT COALESCE(SUM(approved_value), 0) INTO v_paid
    FROM service_orders
    WHERE contract_id = v_contract.id
      AND status = 'paga';

    SELECT COALESCE(SUM(total_value), 0) INTO v_committed
    FROM commitment_notes
    WHERE contract_id = v_contract.id;

    UPDATE contracts
    SET executed_value = v_executed,
        invoiced_value = v_invoiced,
        paid_value = v_paid,
        committed_value = v_committed,
        updated_at = now()
    WHERE id = v_contract.id;

    v_fixed := v_fixed + 1;
  END LOOP;

  RETURN jsonb_build_object('contracts_updated', v_fixed);
END;
$$;

GRANT EXECUTE ON FUNCTION recalculate_contract_financials(uuid) TO authenticated;

-- Confirmação do cliente: só a partir de aguardando_confirmacao_cliente
CREATE OR REPLACE FUNCTION confirm_os_service_by_client(p_os_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_client_id uuid;
  v_os service_orders%ROWTYPE;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() <> 'cliente' THEN
    RAISE EXCEPTION 'Apenas o cliente pode confirmar a execução do serviço';
  END IF;

  v_client_id := get_user_client_id();
  IF v_client_id IS NULL THEN
    RAISE EXCEPTION 'Perfil sem cliente vinculado';
  END IF;

  SELECT * INTO v_os FROM service_orders WHERE id = p_os_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ordem de serviço não encontrada';
  END IF;

  IF v_os.client_id IS DISTINCT FROM v_client_id THEN
    RAISE EXCEPTION 'Esta OS não pertence ao seu cliente';
  END IF;

  IF v_os.status <> 'aguardando_confirmacao_cliente' THEN
    RAISE EXCEPTION 'Esta OS não está aguardando confirmação do cliente';
  END IF;

  IF v_os.client_service_confirmed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Serviço já confirmado pelo cliente';
  END IF;

  UPDATE service_orders
  SET status = 'finalizada',
      client_service_confirmed_at = now(),
      client_service_confirmed_by = v_user,
      finished_at = COALESCE(finished_at, now()),
      updated_at = now()
  WHERE id = p_os_id;

  RETURN jsonb_build_object(
    'success', true,
    'service_order_id', p_os_id,
    'status', 'finalizada'
  );
END;
$$;

-- Triggers idempotentes: uma movimentação por OS por tipo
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
    IF NOT EXISTS (
      SELECT 1 FROM financial_transactions
      WHERE service_order_id = NEW.id AND transaction_type = 'execucao'
    ) THEN
      SELECT (total_value - committed_value) INTO v_saldo FROM contracts WHERE id = NEW.contract_id FOR UPDATE;
      UPDATE contracts SET executed_value = executed_value + v_valor, updated_at = now() WHERE id = NEW.contract_id;
      IF v_user IS NOT NULL THEN
        INSERT INTO financial_transactions
          (contract_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by)
        VALUES (NEW.contract_id, NEW.id, 'execucao', v_valor, v_saldo, v_saldo, v_user);
      END IF;
    END IF;
    NEW.finished_at := COALESCE(NEW.finished_at, now());
  END IF;

  IF NEW.status = 'faturada' AND OLD.status IS DISTINCT FROM 'faturada' THEN
    IF NOT EXISTS (
      SELECT 1 FROM financial_transactions
      WHERE service_order_id = NEW.id AND transaction_type = 'faturamento'
    ) THEN
      UPDATE contracts SET invoiced_value = invoiced_value + v_valor, updated_at = now() WHERE id = NEW.contract_id;
      IF v_user IS NOT NULL THEN
        SELECT (total_value - committed_value) INTO v_saldo FROM contracts WHERE id = NEW.contract_id;
        INSERT INTO financial_transactions
          (contract_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by)
        VALUES (NEW.contract_id, NEW.id, 'faturamento', v_valor, v_saldo, v_saldo, v_user);
      END IF;
    END IF;
    NEW.invoiced_at := COALESCE(NEW.invoiced_at, now());
  END IF;

  IF NEW.status = 'paga' AND OLD.status IS DISTINCT FROM 'paga' THEN
    IF NOT EXISTS (
      SELECT 1 FROM financial_transactions
      WHERE service_order_id = NEW.id AND transaction_type = 'pagamento'
    ) THEN
      UPDATE contracts SET paid_value = paid_value + v_valor, updated_at = now() WHERE id = NEW.contract_id;
      IF v_user IS NOT NULL THEN
        SELECT (total_value - committed_value) INTO v_saldo FROM contracts WHERE id = NEW.contract_id;
        INSERT INTO financial_transactions
          (contract_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by)
        VALUES (NEW.contract_id, NEW.id, 'pagamento', v_valor, v_saldo, v_saldo, v_user);
      END IF;
    END IF;
    NEW.paid_at := COALESCE(NEW.paid_at, now());
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Corrigir todos os contratos existentes
SELECT recalculate_contract_financials(NULL);
