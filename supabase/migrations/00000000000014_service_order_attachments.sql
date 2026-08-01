/*
  Torre Forte — Anexos/fotos em Ordens de Serviço
  Bucket storage + metadados + RLS por perfil
*/

DO $$ BEGIN
  CREATE TYPE os_attachment_category AS ENUM ('diagnostico', 'execucao', 'finalizacao', 'outro');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS service_order_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  file_path text NOT NULL,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  file_size integer NOT NULL DEFAULT 0,
  category os_attachment_category NOT NULL DEFAULT 'outro',
  caption text,
  uploaded_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_os_attachments_os_id ON service_order_attachments(service_order_id);
CREATE INDEX IF NOT EXISTS idx_os_attachments_created_at ON service_order_attachments(created_at DESC);

ALTER TABLE service_order_attachments ENABLE ROW LEVEL SECURITY;

-- Acesso à OS (gestor, cliente dono, credenciado atribuído ou convidado)
CREATE OR REPLACE FUNCTION user_can_access_os(p_os_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM service_orders so
    WHERE so.id = p_os_id
      AND (
        get_user_role() = 'gestor'
        OR so.client_id = get_user_client_id()
        OR so.credenciado_id = get_user_credenciado_id()
        OR credenciado_invited_to_os(so.id)
      )
  );
$$;

GRANT EXECUTE ON FUNCTION user_can_access_os(uuid) TO authenticated;

DROP POLICY IF EXISTS "os_attachments_select" ON service_order_attachments;
CREATE POLICY "os_attachments_select" ON service_order_attachments FOR SELECT TO authenticated
  USING (user_can_access_os(service_order_id));

DROP POLICY IF EXISTS "os_attachments_insert" ON service_order_attachments;
CREATE POLICY "os_attachments_insert" ON service_order_attachments FOR INSERT TO authenticated
  WITH CHECK (
    user_can_access_os(service_order_id)
    AND uploaded_by = auth.uid()
    AND get_user_role() IN ('gestor', 'credenciado')
  );

DROP POLICY IF EXISTS "os_attachments_delete" ON service_order_attachments;
CREATE POLICY "os_attachments_delete" ON service_order_attachments FOR DELETE TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR (uploaded_by = auth.uid() AND get_user_role() = 'credenciado')
  );

-- Storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'os-attachments',
  'os-attachments',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "os_attachments_storage_select" ON storage.objects;
CREATE POLICY "os_attachments_storage_select" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'os-attachments'
    AND user_can_access_os((split_part(name, '/', 1))::uuid)
  );

DROP POLICY IF EXISTS "os_attachments_storage_insert" ON storage.objects;
CREATE POLICY "os_attachments_storage_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'os-attachments'
    AND get_user_role() IN ('gestor', 'credenciado')
    AND user_can_access_os((split_part(name, '/', 1))::uuid)
  );

DROP POLICY IF EXISTS "os_attachments_storage_delete" ON storage.objects;
CREATE POLICY "os_attachments_storage_delete" ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'os-attachments'
    AND get_user_role() IN ('gestor', 'credenciado')
    AND user_can_access_os((split_part(name, '/', 1))::uuid)
  );

COMMENT ON TABLE service_order_attachments IS 'Metadados de fotos/PDFs anexados às ordens de serviço';
