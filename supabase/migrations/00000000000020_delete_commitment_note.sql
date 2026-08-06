/*
  Torre Forte — Exclusão de Nota de Empenho
  - Estorna o valor empenhado no contrato
  - Registra movimentação financial_transactions (estorno_empenho)
  - Remove a NE (itens em cascade)
*/

CREATE OR REPLACE FUNCTION delete_commitment_note(p_note_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_note commitment_notes%ROWTYPE;
  v_saldo numeric(15,2);
  v_committed numeric(15,2);
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() != 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestores podem excluir notas de empenho';
  END IF;

  SELECT * INTO v_note
  FROM commitment_notes
  WHERE id = p_note_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nota de empenho não encontrada';
  END IF;

  SELECT (total_value - committed_value), committed_value
  INTO v_saldo, v_committed
  FROM contracts
  WHERE id = v_note.contract_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contrato não encontrado';
  END IF;

  IF v_committed < v_note.total_value THEN
    RAISE EXCEPTION 'Empenhado do contrato é menor que o valor da NE — ajuste manual necessário';
  END IF;

  UPDATE contracts
  SET
    committed_value = committed_value - v_note.total_value,
    updated_at = now()
  WHERE id = v_note.contract_id;

  INSERT INTO financial_transactions (
    contract_id, commitment_note_id, transaction_type, amount,
    balance_before, balance_after, created_by, notes
  ) VALUES (
    v_note.contract_id, v_note.id, 'estorno_empenho', v_note.total_value,
    v_saldo, v_saldo + v_note.total_value, v_user,
    'Estorno NE ' || v_note.number
  );

  DELETE FROM commitment_notes WHERE id = v_note.id;

  RETURN jsonb_build_object(
    'success', true,
    'commitment_note_id', p_note_id,
    'total_value', v_note.total_value,
    'committed_value', (SELECT committed_value FROM contracts WHERE id = v_note.contract_id)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION delete_commitment_note(uuid) TO authenticated;
