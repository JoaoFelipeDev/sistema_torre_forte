/*
  Torre Forte — Edição de Nota de Empenho (somente gestor)
  - Atualiza campos, itens e ajusta empenhado pelo delta de valor
*/

CREATE OR REPLACE FUNCTION update_commitment_note(
  p_note_id uuid,
  p_year int,
  p_type text,
  p_number text,
  p_ug_emitente text,
  p_favorecido text,
  p_processo text,
  p_licitacao text,
  p_issue_date date,
  p_validity_date date,
  p_ptres text,
  p_fonte text,
  p_natureza text,
  p_ugr text,
  p_plano_interno text,
  p_delivery_location text,
  p_complementary_info text,
  p_pdf_url text,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_note commitment_notes%ROWTYPE;
  v_saldo numeric(15,2);
  v_block boolean;
  v_total numeric(15,2) := 0;
  v_delta numeric(15,2);
  v_executed numeric(15,2);
  v_committed numeric(15,2);
  v_contract_total numeric(15,2);
  v_item jsonb;
  v_sort int := 0;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() != 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestores podem editar notas de empenho';
  END IF;

  IF p_number IS NULL OR trim(p_number) = '' THEN
    RAISE EXCEPTION 'Número da NE é obrigatório';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Informe ao menos um item na NE';
  END IF;

  SELECT * INTO v_note
  FROM commitment_notes
  WHERE id = p_note_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nota de empenho não encontrada';
  END IF;

  IF EXISTS (
    SELECT 1 FROM commitment_notes
    WHERE number = trim(p_number) AND id IS DISTINCT FROM p_note_id
  ) THEN
    RAISE EXCEPTION 'Já existe uma NE com o número %', trim(p_number);
  END IF;

  SELECT COALESCE(SUM((elem->>'quantity')::numeric * (elem->>'unit_price')::numeric), 0)
  INTO v_total
  FROM jsonb_array_elements(p_items) AS elem;

  IF v_total <= 0 THEN
    RAISE EXCEPTION 'Total da NE deve ser maior que zero';
  END IF;

  v_delta := v_total - v_note.total_value;

  SELECT
    COALESCE(committed_value, 0),
    COALESCE(executed_value, 0),
    total_value,
    block_overdraft,
    GREATEST(total_value - COALESCE(committed_value, 0), 0)
  INTO v_committed, v_executed, v_contract_total, v_block, v_saldo
  FROM contracts
  WHERE id = v_note.contract_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contrato não encontrado';
  END IF;

  IF (v_committed + v_delta) < v_executed THEN
    RAISE EXCEPTION 'O novo valor da NE não pode ser menor que o já executado no contrato (empenhado mínimo: R$ %)',
      to_char(v_executed - (v_committed - v_note.total_value), 'FM999G999G990D00');
  END IF;

  IF v_block AND v_delta > 0 AND v_saldo < v_delta THEN
    RAISE EXCEPTION 'Esta alteração excede o saldo disponível para empenho em R$ %',
      to_char(v_delta - v_saldo, 'FM999G999G990D00');
  END IF;

  DELETE FROM commitment_note_items WHERE commitment_note_id = p_note_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    INSERT INTO commitment_note_items (commitment_note_id, description, quantity, unit_price, sort_order)
    VALUES (
      p_note_id,
      trim(v_item->>'description'),
      GREATEST((v_item->>'quantity')::numeric, 0.0001),
      GREATEST((v_item->>'unit_price')::numeric, 0),
      v_sort
    );
    v_sort := v_sort + 1;
  END LOOP;

  UPDATE commitment_notes SET
    year = p_year,
    type = COALESCE(NULLIF(trim(p_type), ''), 'NE'),
    number = trim(p_number),
    ug_emitente = p_ug_emitente,
    favorecido = p_favorecido,
    processo = p_processo,
    licitacao = p_licitacao,
    issue_date = p_issue_date,
    validity_date = p_validity_date,
    ptres = p_ptres,
    fonte = p_fonte,
    natureza = p_natureza,
    ugr = p_ugr,
    plano_interno = p_plano_interno,
    delivery_location = p_delivery_location,
    complementary_info = p_complementary_info,
    total_value = v_total,
    pdf_url = COALESCE(p_pdf_url, pdf_url)
  WHERE id = p_note_id;

  IF v_delta <> 0 THEN
    UPDATE contracts
    SET committed_value = committed_value + v_delta, updated_at = now()
    WHERE id = v_note.contract_id;

    INSERT INTO financial_transactions (
      contract_id, commitment_note_id, transaction_type, amount,
      balance_before, balance_after, created_by, notes
    ) VALUES (
      v_note.contract_id, p_note_id,
      CASE WHEN v_delta > 0 THEN 'empenho' ELSE 'estorno_empenho' END,
      ABS(v_delta),
      v_saldo,
      GREATEST(v_saldo - v_delta, 0),
      v_user,
      'Ajuste NE ' || trim(p_number)
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'commitment_note_id', p_note_id,
    'total_value', v_total,
    'committed_value', (SELECT committed_value FROM contracts WHERE id = v_note.contract_id)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION update_commitment_note TO authenticated;
