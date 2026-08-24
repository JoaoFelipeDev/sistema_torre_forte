/*
  Reverter pagamento de OS (Financeiro do gestor)
  - Volta o status de 'paga' para 'faturada'
  - Estorna paid_value do contrato
  - Remove o lançamento 'pagamento' do ledger (para permitir novo lançamento idempotente
    caso a OS seja paga novamente) e registra um 'estorno_pagamento' para auditoria
*/

ALTER TYPE financial_transaction_type ADD VALUE IF NOT EXISTS 'estorno_pagamento';

CREATE OR REPLACE FUNCTION revert_os_payment(
  p_os_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_os service_orders%ROWTYPE;
  v_valor numeric(15,2);
  v_saldo numeric(15,2);
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() <> 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestores podem reverter pagamento de OS';
  END IF;

  SELECT * INTO v_os FROM service_orders WHERE id = p_os_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ordem de serviço não encontrada';
  END IF;

  IF v_os.status <> 'paga' THEN
    RAISE EXCEPTION 'Somente OS pagas podem ter o pagamento revertido (status atual: %)', v_os.status;
  END IF;

  v_valor := COALESCE(v_os.approved_value, 0);

  UPDATE service_orders
  SET status = 'faturada',
      paid_at = NULL,
      payment_method = NULL,
      payment_reference = NULL,
      payment_notes = NULL,
      paid_by = NULL,
      updated_at = now()
  WHERE id = p_os_id;

  IF v_valor > 0 THEN
    SELECT (total_value - committed_value) INTO v_saldo FROM contracts WHERE id = v_os.contract_id FOR UPDATE;

    UPDATE contracts
    SET paid_value = GREATEST(paid_value - v_valor, 0),
        updated_at = now()
    WHERE id = v_os.contract_id;

    -- remove o lançamento original de pagamento para manter o trigger idempotente
    -- em uma nova baixa futura desta mesma OS
    DELETE FROM financial_transactions
    WHERE service_order_id = p_os_id AND transaction_type = 'pagamento';

    INSERT INTO financial_transactions
      (contract_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by, notes)
    VALUES (
      v_os.contract_id, p_os_id, 'estorno_pagamento', v_valor, v_saldo, v_saldo, v_user,
      NULLIF(TRIM(COALESCE(p_reason, '')), '')
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'service_order_id', p_os_id,
    'status', 'faturada'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION revert_os_payment(uuid, text) TO authenticated;
