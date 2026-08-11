/*
  Torre Forte — Documentos de cadastro do credenciado
  Bucket storage + metadados + RLS (gestor gerencia; credenciado consulta os próprios)
*/

DO $$ BEGIN
  CREATE TYPE credenciado_doc_category AS ENUM (
    'contrato_social', 'cnpj', 'alvara', 'certificado', 'outro'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS credenciado_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  credenciado_id uuid NOT NULL REFERENCES credenciados(id) ON DELETE CASCADE,
  file_path text NOT NULL,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  file_size integer NOT NULL DEFAULT 0,
  category credenciado_doc_category NOT NULL DEFAULT 'outro',
  caption text,
  uploaded_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credenciado_attachments_cred_id
  ON credenciado_attachments(credenciado_id);
CREATE INDEX IF NOT EXISTS idx_credenciado_attachments_created_at
  ON credenciado_attachments(created_at DESC);

ALTER TABLE credenciado_attachments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION user_can_access_credenciado_docs(p_credenciado_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT
    get_user_role() = 'gestor'
    OR get_user_credenciado_id() = p_credenciado_id;
$$;

GRANT EXECUTE ON FUNCTION user_can_access_credenciado_docs(uuid) TO authenticated;

DROP POLICY IF EXISTS "credenciado_attachments_select" ON credenciado_attachments;
CREATE POLICY "credenciado_attachments_select" ON credenciado_attachments
  FOR SELECT TO authenticated
  USING (user_can_access_credenciado_docs(credenciado_id));

DROP POLICY IF EXISTS "credenciado_attachments_insert" ON credenciado_attachments;
CREATE POLICY "credenciado_attachments_insert" ON credenciado_attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    get_user_role() = 'gestor'
    AND uploaded_by = auth.uid()
    AND user_can_access_credenciado_docs(credenciado_id)
  );

DROP POLICY IF EXISTS "credenciado_attachments_delete" ON credenciado_attachments;
CREATE POLICY "credenciado_attachments_delete" ON credenciado_attachments
  FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'credenciado-documents',
  'credenciado-documents',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "credenciado_docs_storage_select" ON storage.objects;
CREATE POLICY "credenciado_docs_storage_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'credenciado-documents'
    AND user_can_access_credenciado_docs((split_part(name, '/', 1))::uuid)
  );

DROP POLICY IF EXISTS "credenciado_docs_storage_insert" ON storage.objects;
CREATE POLICY "credenciado_docs_storage_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'credenciado-documents'
    AND get_user_role() = 'gestor'
    AND user_can_access_credenciado_docs((split_part(name, '/', 1))::uuid)
  );

DROP POLICY IF EXISTS "credenciado_docs_storage_delete" ON storage.objects;
CREATE POLICY "credenciado_docs_storage_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'credenciado-documents'
    AND get_user_role() = 'gestor'
    AND user_can_access_credenciado_docs((split_part(name, '/', 1))::uuid)
  );

COMMENT ON TABLE credenciado_attachments IS 'Documentos de cadastro arquivados por credenciado (CNPJ, contrato social, alvará, etc.)';
