/*
  Torre Forte — Fechamento da OS com NF (credenciado)
  - Categoria de anexo nota_fiscal
  - Metadados de NF na OS
  - RPC submit_os_invoice: em_execucao → finalizada → faturada

  Pré-requisito recomendado: migration 14 (anexos OS).
  Se o enum ainda não existir (14 não aplicada), criamos aqui.
*/

DO $$ BEGIN
  CREATE TYPE os_attachment_category AS ENUM ('diagnostico', 'execucao', 'finalizacao', 'outro');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TYPE os_attachment_category ADD VALUE IF NOT EXISTS 'nota_fiscal';

-- Garante tabela de anexos (no-op se a 14 já rodou)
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

ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS invoice_number text,
  ADD COLUMN IF NOT EXISTS invoice_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS invoice_submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN service_orders.invoice_number IS 'Número da NF ou documento equivalente enviado pelo credenciado';
COMMENT ON COLUMN service_orders.invoice_submitted_at IS 'Quando o credenciado enviou a NF e gerou o faturamento';

CREATE OR REPLACE FUNCTION submit_os_invoice(
  p_os_id uuid,
  p_invoice_number text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_role user_role;
  v_credenciado_id uuid;
  v_os service_orders%ROWTYPE;
  v_photo_count integer;
  v_nf_count integer;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  v_role := get_user_role();
  IF v_role <> 'credenciado' THEN
    RAISE EXCEPTION 'Apenas o credenciado pode enviar NF e faturar a OS';
  END IF;

  v_credenciado_id := get_user_credenciado_id();
  IF v_credenciado_id IS NULL THEN
    RAISE EXCEPTION 'Perfil sem credenciado vinculado';
  END IF;

  SELECT * INTO v_os FROM service_orders WHERE id = p_os_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ordem de serviço não encontrada';
  END IF;

  IF v_os.credenciado_id IS DISTINCT FROM v_credenciado_id THEN
    RAISE EXCEPTION 'Esta OS não está atribuída ao seu credenciado';
  END IF;

  IF v_os.status NOT IN ('em_execucao', 'finalizada') THEN
    RAISE EXCEPTION 'A OS precisa estar em execução (ou finalizada sem NF) para enviar a nota fiscal';
  END IF;

  IF v_os.status = 'finalizada' AND v_os.invoice_submitted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Nota fiscal já enviada para esta OS';
  END IF;

  SELECT COUNT(*) INTO v_photo_count
  FROM service_order_attachments
  WHERE service_order_id = p_os_id
    AND category IN ('execucao', 'finalizacao')
    AND mime_type LIKE 'image/%';

  IF v_photo_count < 1 THEN
    RAISE EXCEPTION 'Anexe ao menos uma foto de execução ou finalização antes de faturar';
  END IF;

  SELECT COUNT(*) INTO v_nf_count
  FROM service_order_attachments
  WHERE service_order_id = p_os_id
    AND category::text = 'nota_fiscal';

  IF v_nf_count < 1 THEN
    RAISE EXCEPTION 'Anexe a nota fiscal (ou documento equivalente) antes de faturar';
  END IF;

  -- Dispara ledger de execução
  IF v_os.status = 'em_execucao' THEN
    UPDATE service_orders
    SET status = 'finalizada',
        finished_at = COALESCE(finished_at, now()),
        updated_at = now()
    WHERE id = p_os_id;
  END IF;

  -- Dispara ledger de faturamento + metadados da NF
  UPDATE service_orders
  SET status = 'faturada',
      invoice_number = NULLIF(TRIM(COALESCE(p_invoice_number, '')), ''),
      invoice_submitted_at = now(),
      invoice_submitted_by = v_user,
      invoiced_at = COALESCE(invoiced_at, now()),
      updated_at = now()
  WHERE id = p_os_id;

  RETURN jsonb_build_object(
    'success', true,
    'service_order_id', p_os_id,
    'status', 'faturada',
    'invoice_number', NULLIF(TRIM(COALESCE(p_invoice_number, '')), '')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION submit_os_invoice(uuid, text) TO authenticated;
