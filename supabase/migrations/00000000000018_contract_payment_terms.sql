/*
  Torre Forte — Prazo de pagamento por contrato + margem para o credenciado

  Exemplo: contrato Marinha payment_term_days = 20
           buffer credenciado = 25
           → payment_due_date = data do faturamento + 45 dias
*/

ALTER TABLE contracts
  ADD COLUMN IF NOT EXISTS payment_term_days integer NOT NULL DEFAULT 30
    CHECK (payment_term_days >= 0),
  ADD COLUMN IF NOT EXISTS credenciado_payment_buffer_days integer NOT NULL DEFAULT 25
    CHECK (credenciado_payment_buffer_days >= 0);

COMMENT ON COLUMN contracts.payment_term_days IS
  'Prazo de recebimento do contrato (dias), definido no instrumento (ex.: 20 Marinha)';
COMMENT ON COLUMN contracts.credenciado_payment_buffer_days IS
  'Margem adicional (dias) além do prazo do contrato para pagar o credenciado (padrão 25)';

ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS payment_due_date date;

COMMENT ON COLUMN service_orders.payment_due_date IS
  'Previsão de pagamento ao credenciado = invoiced_at + payment_term_days + buffer';

CREATE OR REPLACE FUNCTION compute_os_payment_due_date(
  p_contract_id uuid,
  p_from timestamptz DEFAULT now()
)
RETURNS date
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT (
    (COALESCE(p_from, now())::date)
    + COALESCE(c.payment_term_days, 30)
    + COALESCE(c.credenciado_payment_buffer_days, 25)
  )::date
  FROM contracts c
  WHERE c.id = p_contract_id;
$$;

-- Ao faturar (qualquer caminho: RPC ou gestor), calcula a data prevista se ainda vazia
CREATE OR REPLACE FUNCTION set_os_payment_due_on_invoice()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'faturada' AND OLD.status IS DISTINCT FROM 'faturada' THEN
    NEW.invoiced_at := COALESCE(NEW.invoiced_at, now());
    IF NEW.payment_due_date IS NULL THEN
      NEW.payment_due_date := compute_os_payment_due_date(NEW.contract_id, NEW.invoiced_at);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_os_payment_due_on_invoice ON service_orders;
CREATE TRIGGER trigger_os_payment_due_on_invoice
  BEFORE UPDATE OF status ON service_orders
  FOR EACH ROW
  EXECUTE FUNCTION set_os_payment_due_on_invoice();

-- Atualiza RPC de fechamento com NF para preencher payment_due_date explicitamente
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
  v_due date;
  v_invoiced_at timestamptz;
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

  IF v_os.status = 'em_execucao' THEN
    UPDATE service_orders
    SET status = 'finalizada',
        finished_at = COALESCE(finished_at, now()),
        updated_at = now()
    WHERE id = p_os_id;
  END IF;

  v_invoiced_at := now();
  v_due := compute_os_payment_due_date(v_os.contract_id, v_invoiced_at);

  UPDATE service_orders
  SET status = 'faturada',
      invoice_number = NULLIF(TRIM(COALESCE(p_invoice_number, '')), ''),
      invoice_submitted_at = now(),
      invoice_submitted_by = v_user,
      invoiced_at = COALESCE(invoiced_at, v_invoiced_at),
      payment_due_date = COALESCE(payment_due_date, v_due),
      updated_at = now()
  WHERE id = p_os_id;

  RETURN jsonb_build_object(
    'success', true,
    'service_order_id', p_os_id,
    'status', 'faturada',
    'invoice_number', NULLIF(TRIM(COALESCE(p_invoice_number, '')), ''),
    'payment_due_date', v_due
  );
END;
$$;

GRANT EXECUTE ON FUNCTION submit_os_invoice(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION compute_os_payment_due_date(uuid, timestamptz) TO authenticated;
