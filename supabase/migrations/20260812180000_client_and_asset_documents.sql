/*
  Documentos de cadastro do cliente + foto principal de veículos e embarcações.
*/

DO $$ BEGIN
  CREATE TYPE client_doc_category AS ENUM (
    'contrato', 'cnpj', 'procuracao', 'certificado', 'outro'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS client_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  file_path text NOT NULL,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  file_size integer NOT NULL DEFAULT 0,
  category client_doc_category NOT NULL DEFAULT 'outro',
  caption text,
  uploaded_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_client_attachments_client_id ON client_attachments(client_id);
CREATE INDEX IF NOT EXISTS idx_client_attachments_created_at ON client_attachments(created_at DESC);

ALTER TABLE client_attachments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION user_can_access_client_docs(p_client_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT
    get_user_role() = 'gestor'
    OR get_user_client_id() = p_client_id;
$$;

GRANT EXECUTE ON FUNCTION user_can_access_client_docs(uuid) TO authenticated;

DROP POLICY IF EXISTS "client_attachments_select" ON client_attachments;
CREATE POLICY "client_attachments_select" ON client_attachments
  FOR SELECT TO authenticated
  USING (user_can_access_client_docs(client_id));

DROP POLICY IF EXISTS "client_attachments_insert" ON client_attachments;
CREATE POLICY "client_attachments_insert" ON client_attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    get_user_role() = 'gestor'
    AND uploaded_by = auth.uid()
    AND user_can_access_client_docs(client_id)
  );

DROP POLICY IF EXISTS "client_attachments_delete" ON client_attachments;
CREATE POLICY "client_attachments_delete" ON client_attachments
  FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS photo_path text;
ALTER TABLE vessels ADD COLUMN IF NOT EXISTS photo_path text;

COMMENT ON COLUMN vehicles.photo_path IS 'Caminho da foto principal do veículo no bucket asset-photos';
COMMENT ON COLUMN vessels.photo_path IS 'Caminho da foto principal da embarcação no bucket asset-photos';

CREATE OR REPLACE FUNCTION user_can_access_vehicle_photo(p_vehicle_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM vehicles v
    WHERE v.id = p_vehicle_id
      AND (
        get_user_role() = 'gestor'
        OR v.client_id = get_user_client_id()
        OR EXISTS (
          SELECT 1 FROM service_orders so
          WHERE so.vehicle_id = v.id AND so.credenciado_id = get_user_credenciado_id()
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION user_can_access_vessel_photo(p_vessel_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM vessels v
    WHERE v.id = p_vessel_id
      AND (
        get_user_role() = 'gestor'
        OR v.client_id = get_user_client_id()
        OR EXISTS (
          SELECT 1 FROM service_orders so
          WHERE so.vessel_id = v.id AND so.credenciado_id = get_user_credenciado_id()
        )
      )
  );
$$;

GRANT EXECUTE ON FUNCTION user_can_access_vehicle_photo(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION user_can_access_vessel_photo(uuid) TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'client-documents',
  'client-documents',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'asset-photos',
  'asset-photos',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "client_docs_storage_select" ON storage.objects;
CREATE POLICY "client_docs_storage_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'client-documents'
    AND user_can_access_client_docs((split_part(name, '/', 1))::uuid)
  );

DROP POLICY IF EXISTS "client_docs_storage_insert" ON storage.objects;
CREATE POLICY "client_docs_storage_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'client-documents'
    AND get_user_role() = 'gestor'
    AND user_can_access_client_docs((split_part(name, '/', 1))::uuid)
  );

DROP POLICY IF EXISTS "client_docs_storage_delete" ON storage.objects;
CREATE POLICY "client_docs_storage_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'client-documents'
    AND get_user_role() = 'gestor'
    AND user_can_access_client_docs((split_part(name, '/', 1))::uuid)
  );

DROP POLICY IF EXISTS "asset_photos_storage_select" ON storage.objects;
CREATE POLICY "asset_photos_storage_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'asset-photos'
    AND (
      (split_part(name, '/', 1) = 'vehicles' AND user_can_access_vehicle_photo((split_part(name, '/', 2))::uuid))
      OR (split_part(name, '/', 1) = 'vessels' AND user_can_access_vessel_photo((split_part(name, '/', 2))::uuid))
    )
  );

DROP POLICY IF EXISTS "asset_photos_storage_insert" ON storage.objects;
CREATE POLICY "asset_photos_storage_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'asset-photos'
    AND get_user_role() = 'gestor'
    AND (
      (split_part(name, '/', 1) = 'vehicles' AND user_can_access_vehicle_photo((split_part(name, '/', 2))::uuid))
      OR (split_part(name, '/', 1) = 'vessels' AND user_can_access_vessel_photo((split_part(name, '/', 2))::uuid))
    )
  );

DROP POLICY IF EXISTS "asset_photos_storage_update" ON storage.objects;
CREATE POLICY "asset_photos_storage_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'asset-photos'
    AND get_user_role() = 'gestor'
  )
  WITH CHECK (
    bucket_id = 'asset-photos'
    AND get_user_role() = 'gestor'
  );

DROP POLICY IF EXISTS "asset_photos_storage_delete" ON storage.objects;
CREATE POLICY "asset_photos_storage_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'asset-photos'
    AND get_user_role() = 'gestor'
    AND (
      (split_part(name, '/', 1) = 'vehicles' AND user_can_access_vehicle_photo((split_part(name, '/', 2))::uuid))
      OR (split_part(name, '/', 1) = 'vessels' AND user_can_access_vessel_photo((split_part(name, '/', 2))::uuid))
    )
  );

COMMENT ON TABLE client_attachments IS 'Documentos de cadastro arquivados por cliente';
