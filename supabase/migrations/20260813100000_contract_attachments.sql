/*
  Anexos múltiplos por contrato (PDF e imagens).
  Reutiliza bucket contract-documents com path contracts/{id}/{uuid}.ext
*/

DO $$ BEGIN
  CREATE TYPE contract_doc_category AS ENUM (
    'contrato', 'aditivo', 'termo', 'anexo', 'outro'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS contract_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  file_path text NOT NULL,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  file_size integer NOT NULL DEFAULT 0,
  category contract_doc_category NOT NULL DEFAULT 'anexo',
  caption text,
  uploaded_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contract_attachments_contract_id ON contract_attachments(contract_id);
CREATE INDEX IF NOT EXISTS idx_contract_attachments_created_at ON contract_attachments(created_at DESC);

ALTER TABLE contract_attachments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION user_can_access_contract_docs(p_contract_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM contracts c
    WHERE c.id = p_contract_id
      AND (
        get_user_role() = 'gestor'
        OR c.client_id = get_user_client_id()
      )
  );
$$;

GRANT EXECUTE ON FUNCTION user_can_access_contract_docs(uuid) TO authenticated;

DROP POLICY IF EXISTS "contract_attachments_select" ON contract_attachments;
CREATE POLICY "contract_attachments_select" ON contract_attachments
  FOR SELECT TO authenticated
  USING (user_can_access_contract_docs(contract_id));

DROP POLICY IF EXISTS "contract_attachments_insert" ON contract_attachments;
CREATE POLICY "contract_attachments_insert" ON contract_attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    get_user_role() = 'gestor'
    AND uploaded_by = auth.uid()
    AND user_can_access_contract_docs(contract_id)
  );

DROP POLICY IF EXISTS "contract_attachments_delete" ON contract_attachments;
CREATE POLICY "contract_attachments_delete" ON contract_attachments
  FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

UPDATE storage.buckets
SET allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
WHERE id = 'contract-documents';

COMMENT ON TABLE contract_attachments IS 'Documentos anexados ao contrato (PDF, imagens)';
