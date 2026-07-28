/*
  Torre Forte — Notas de Empenho (NE) vinculadas a contratos
  - Anexo PDF do contrato
  - Cadastro de NE com itens e incremento do empenhado (committed_value)
*/

-- Anexo do contrato
ALTER TABLE contracts
  ADD COLUMN IF NOT EXISTS attachment_url text;

-- Notas de empenho
CREATE TABLE IF NOT EXISTS commitment_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  year int NOT NULL,
  type text NOT NULL DEFAULT 'NE',
  number text NOT NULL,
  ug_emitente text,
  favorecido text,
  processo text,
  licitacao text,
  issue_date date NOT NULL,
  validity_date date,
  ptres text,
  fonte text,
  natureza text,
  ugr text,
  plano_interno text,
  delivery_location text,
  complementary_info text,
  total_value numeric(15,2) NOT NULL DEFAULT 0,
  pdf_url text,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT commitment_notes_number_unique UNIQUE (number)
);

CREATE TABLE IF NOT EXISTS commitment_note_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  commitment_note_id uuid NOT NULL REFERENCES commitment_notes(id) ON DELETE CASCADE,
  description text NOT NULL,
  quantity numeric(12,4) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price numeric(15,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  total_price numeric(15,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  sort_order int NOT NULL DEFAULT 0
);

ALTER TABLE financial_transactions
  ADD COLUMN IF NOT EXISTS commitment_note_id uuid REFERENCES commitment_notes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_commitment_notes_contract_id ON commitment_notes(contract_id);
CREATE INDEX IF NOT EXISTS idx_commitment_note_items_note_id ON commitment_note_items(commitment_note_id);

ALTER TABLE commitment_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE commitment_note_items ENABLE ROW LEVEL SECURITY;

-- RLS commitment_notes
DROP POLICY IF EXISTS "commitment_notes_select" ON commitment_notes;
CREATE POLICY "commitment_notes_select" ON commitment_notes FOR SELECT TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR EXISTS (
      SELECT 1 FROM contracts c
      WHERE c.id = commitment_notes.contract_id
      AND c.client_id = get_user_client_id()
    )
  );

DROP POLICY IF EXISTS "commitment_notes_insert" ON commitment_notes;
CREATE POLICY "commitment_notes_insert" ON commitment_notes FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "commitment_notes_update" ON commitment_notes;
CREATE POLICY "commitment_notes_update" ON commitment_notes FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "commitment_notes_delete" ON commitment_notes;
CREATE POLICY "commitment_notes_delete" ON commitment_notes FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

-- RLS commitment_note_items (via note)
DROP POLICY IF EXISTS "commitment_note_items_select" ON commitment_note_items;
CREATE POLICY "commitment_note_items_select" ON commitment_note_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM commitment_notes cn
      JOIN contracts c ON c.id = cn.contract_id
      WHERE cn.id = commitment_note_items.commitment_note_id
      AND (get_user_role() = 'gestor' OR c.client_id = get_user_client_id())
    )
  );

DROP POLICY IF EXISTS "commitment_note_items_insert" ON commitment_note_items;
CREATE POLICY "commitment_note_items_insert" ON commitment_note_items FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "commitment_note_items_delete" ON commitment_note_items;
CREATE POLICY "commitment_note_items_delete" ON commitment_note_items FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

-- RPC: registrar NE e incrementar empenhado
CREATE OR REPLACE FUNCTION register_commitment_note(
  p_contract_id uuid,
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
  v_saldo numeric(15,2);
  v_block boolean;
  v_total numeric(15,2) := 0;
  v_note_id uuid;
  v_item jsonb;
  v_sort int := 0;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() != 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestores podem registrar notas de empenho';
  END IF;

  IF p_number IS NULL OR trim(p_number) = '' THEN
    RAISE EXCEPTION 'Número da NE é obrigatório';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Informe ao menos um item na NE';
  END IF;

  SELECT COALESCE(SUM((elem->>'quantity')::numeric * (elem->>'unit_price')::numeric), 0)
  INTO v_total
  FROM jsonb_array_elements(p_items) AS elem;

  IF v_total <= 0 THEN
    RAISE EXCEPTION 'Total da NE deve ser maior que zero';
  END IF;

  SELECT (total_value - committed_value), block_overdraft
  INTO v_saldo, v_block
  FROM contracts WHERE id = p_contract_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contrato não encontrado';
  END IF;

  IF v_block AND v_saldo < v_total THEN
    RAISE EXCEPTION 'Esta NE excede o saldo disponível em R$ %',
      to_char(v_total - v_saldo, 'FM999G999G990D00');
  END IF;

  INSERT INTO commitment_notes (
    contract_id, year, type, number, ug_emitente, favorecido, processo, licitacao,
    issue_date, validity_date, ptres, fonte, natureza, ugr, plano_interno,
    delivery_location, complementary_info, total_value, pdf_url, created_by
  ) VALUES (
    p_contract_id, p_year, COALESCE(NULLIF(trim(p_type), ''), 'NE'), trim(p_number),
    p_ug_emitente, p_favorecido, p_processo, p_licitacao,
    p_issue_date, p_validity_date, p_ptres, p_fonte, p_natureza, p_ugr, p_plano_interno,
    p_delivery_location, p_complementary_info, v_total, p_pdf_url, v_user
  )
  RETURNING id INTO v_note_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    INSERT INTO commitment_note_items (commitment_note_id, description, quantity, unit_price, sort_order)
    VALUES (
      v_note_id,
      trim(v_item->>'description'),
      GREATEST((v_item->>'quantity')::numeric, 0.0001),
      GREATEST((v_item->>'unit_price')::numeric, 0),
      v_sort
    );
    v_sort := v_sort + 1;
  END LOOP;

  UPDATE contracts
  SET committed_value = committed_value + v_total, updated_at = now()
  WHERE id = p_contract_id;

  INSERT INTO financial_transactions (
    contract_id, commitment_note_id, transaction_type, amount,
    balance_before, balance_after, created_by, notes
  ) VALUES (
    p_contract_id, v_note_id, 'empenho', v_total,
    v_saldo, v_saldo - v_total, v_user,
    'NE ' || trim(p_number)
  );

  RETURN jsonb_build_object(
    'success', true,
    'commitment_note_id', v_note_id,
    'total_value', v_total,
    'committed_value', (SELECT committed_value FROM contracts WHERE id = p_contract_id)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION register_commitment_note TO authenticated;

-- Storage bucket para documentos de contrato e NE
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'contract-documents',
  'contract-documents',
  false,
  10485760,
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "contract_docs_select" ON storage.objects;
CREATE POLICY "contract_docs_select" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'contract-documents'
    AND (
      get_user_role() = 'gestor'
      OR EXISTS (
        SELECT 1 FROM contracts c
        WHERE c.id::text = split_part(name, '/', 2)
        AND c.client_id = get_user_client_id()
      )
    )
  );

DROP POLICY IF EXISTS "contract_docs_insert" ON storage.objects;
CREATE POLICY "contract_docs_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'contract-documents'
    AND get_user_role() = 'gestor'
  );

DROP POLICY IF EXISTS "contract_docs_update" ON storage.objects;
CREATE POLICY "contract_docs_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'contract-documents' AND get_user_role() = 'gestor')
  WITH CHECK (bucket_id = 'contract-documents' AND get_user_role() = 'gestor');

DROP POLICY IF EXISTS "contract_docs_delete" ON storage.objects;
CREATE POLICY "contract_docs_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'contract-documents' AND get_user_role() = 'gestor');
