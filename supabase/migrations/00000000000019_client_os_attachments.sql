/*
  Torre Forte — Cliente pode anexar fotos/PDFs nas próprias OS
  + bucket aceita HEIC (fotos de celular)
*/

DROP POLICY IF EXISTS "os_attachments_insert" ON service_order_attachments;
CREATE POLICY "os_attachments_insert" ON service_order_attachments FOR INSERT TO authenticated
  WITH CHECK (
    user_can_access_os(service_order_id)
    AND uploaded_by = auth.uid()
    AND get_user_role() IN ('gestor', 'credenciado', 'cliente')
    AND (
      get_user_role() != 'cliente'
      OR category::text != 'nota_fiscal'
    )
  );

DROP POLICY IF EXISTS "os_attachments_storage_insert" ON storage.objects;
CREATE POLICY "os_attachments_storage_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'os-attachments'
    AND get_user_role() IN ('gestor', 'credenciado', 'cliente')
    AND user_can_access_os((split_part(name, '/', 1))::uuid)
  );

UPDATE storage.buckets
SET
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
    'application/pdf'
  ]
WHERE id = 'os-attachments';
