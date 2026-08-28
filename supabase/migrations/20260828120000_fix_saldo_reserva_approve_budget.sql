/*
  Corrige Saldo Disponível que NÃO caía ao aceitar proposta.

  Causa:
  - A migration 20260629211728 recriou trigger_budget_approval DEPOIS que
    00000000000001 o tinha removido. Esse trigger soma committed_value
    quando o orçamento vira 'aprovado'.
  - approve_budget já reserva via OS (pending) SEM inflar o empenho (NE).
  - Resultado: committed += valor e pending += valor → saldo UI permanece igual.
  - Ao sair para aguardando_confirmacao_cliente, a reserva some e o saldo SOBE.

  Também:
  - Remove trigger_os_finish legado (dupla contagem com handle_os_financial_transition)
  - Inclui aguardando_confirmacao_cliente nas reservas
  - Inclui aguardando_validacao_pagamento nos contadores de executado/faturado
  - Recalcula committed/executed a partir das fontes corretas
*/

-- 1) Remover triggers legados que distorcem o empenho/execução
DROP TRIGGER IF EXISTS trigger_budget_approval ON budgets;
DROP FUNCTION IF EXISTS update_contract_on_budget_approval();

DROP TRIGGER IF EXISTS trigger_os_finish ON service_orders;
DROP FUNCTION IF EXISTS update_contract_on_os_finish();

-- 2) Reservas: inclui confirmação do cliente (serviço feito, ainda não finalizado financeiramente)
CREATE OR REPLACE FUNCTION contract_pending_approved_amount(
  p_contract_id uuid,
  p_exclude_os_id uuid DEFAULT NULL
)
RETURNS numeric(15,2)
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(SUM(so.approved_value), 0)
  FROM service_orders so
  WHERE so.contract_id = p_contract_id
    AND so.status IN (
      'aguardando_liberacao',
      'aprovada',
      'em_execucao',
      'aguardando_confirmacao_cliente'
    )
    AND so.approved_value > 0
    AND (p_exclude_os_id IS NULL OR so.id IS DISTINCT FROM p_exclude_os_id);
$$;

GRANT EXECUTE ON FUNCTION contract_pending_approved_amount(uuid, uuid) TO authenticated;

-- 3) Contadores: pagamento em validação continua contando como executado/faturado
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
      AND status IN ('finalizada', 'faturada', 'aguardando_validacao_pagamento', 'paga');

    SELECT COALESCE(SUM(approved_value), 0) INTO v_invoiced
    FROM service_orders
    WHERE contract_id = v_contract.id
      AND status IN ('faturada', 'aguardando_validacao_pagamento', 'paga');

    SELECT COALESCE(SUM(approved_value), 0) INTO v_paid
    FROM service_orders
    WHERE contract_id = v_contract.id
      AND status = 'paga';

    -- Empenhado = apenas Notas de Empenho (NE), nunca aprovação de orçamento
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

-- 4) Repara contratos já distorcidos pelo trigger legado
SELECT recalculate_contract_financials(NULL);
