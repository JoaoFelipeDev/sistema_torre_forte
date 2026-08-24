/*
  Confirmação do cliente antes do faturamento pelo credenciado
  Fluxo: em_execucao → aguardando_confirmacao_cliente → (cliente confirma) → finalizada → faturada
*/

ALTER TYPE os_status ADD VALUE IF NOT EXISTS 'aguardando_confirmacao_cliente';

ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS client_service_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS client_service_confirmed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN service_orders.client_service_confirmed_at IS 'Quando o cliente confirmou que o serviço foi executado corretamente';
COMMENT ON COLUMN service_orders.client_service_confirmed_by IS 'Usuário cliente que confirmou a execução';

CREATE OR REPLACE FUNCTION confirm_os_service_by_client(p_os_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_client_id uuid;
  v_os service_orders%ROWTYPE;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() <> 'cliente' THEN
    RAISE EXCEPTION 'Apenas o cliente pode confirmar a execução do serviço';
  END IF;

  v_client_id := get_user_client_id();
  IF v_client_id IS NULL THEN
    RAISE EXCEPTION 'Perfil sem cliente vinculado';
  END IF;

  SELECT * INTO v_os FROM service_orders WHERE id = p_os_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ordem de serviço não encontrada';
  END IF;

  IF v_os.client_id IS DISTINCT FROM v_client_id THEN
    RAISE EXCEPTION 'Esta OS não pertence ao seu cliente';
  END IF;

  IF v_os.status NOT IN ('aguardando_confirmacao_cliente', 'finalizada') THEN
    RAISE EXCEPTION 'Esta OS não está aguardando confirmação do cliente';
  END IF;

  IF v_os.client_service_confirmed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Serviço já confirmado pelo cliente';
  END IF;

  UPDATE service_orders
  SET status = 'finalizada',
      client_service_confirmed_at = now(),
      client_service_confirmed_by = v_user,
      finished_at = COALESCE(finished_at, now()),
      updated_at = now()
  WHERE id = p_os_id;

  RETURN jsonb_build_object(
    'success', true,
    'service_order_id', p_os_id,
    'status', 'finalizada'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION confirm_os_service_by_client(uuid) TO authenticated;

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
  IF v_user IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado'; END IF;

  v_role := get_user_role();
  IF v_role <> 'credenciado' THEN
    RAISE EXCEPTION 'Apenas o credenciado pode enviar NF e faturar a OS';
  END IF;

  v_credenciado_id := get_user_credenciado_id();
  IF v_credenciado_id IS NULL THEN RAISE EXCEPTION 'Perfil sem credenciado vinculado'; END IF;

  SELECT * INTO v_os FROM service_orders WHERE id = p_os_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ordem de serviço não encontrada'; END IF;
  IF v_os.credenciado_id IS DISTINCT FROM v_credenciado_id THEN
    RAISE EXCEPTION 'Esta OS não está atribuída ao seu credenciado';
  END IF;

  IF v_os.status <> 'finalizada' THEN
    RAISE EXCEPTION 'A OS precisa estar finalizada e confirmada pelo cliente para enviar a nota fiscal';
  END IF;

  IF v_os.client_service_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Aguardando confirmação do cliente antes de faturar';
  END IF;

  IF v_os.invoice_submitted_at IS NOT NULL THEN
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

  v_invoiced_at := now();
  v_due := compute_os_payment_due_date(v_credenciado_id, v_invoiced_at);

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

CREATE OR REPLACE FUNCTION notify_os_status_milestone()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type text;
  v_title text;
  v_message text;
  v_valor text;
  v_link text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  v_valor := to_char(COALESCE(NEW.approved_value, 0), 'FM999G999G990D00');

  IF NEW.status = 'aguardando_confirmacao_cliente'
     AND OLD.status IS DISTINCT FROM 'aguardando_confirmacao_cliente' THEN
    v_type := 'os_aguardando_confirmacao';
    v_title := 'Confirme a execução do serviço';
    v_message := format(
      'A OS %s — %s foi concluída pela oficina. Confirme se o serviço foi realizado corretamente.',
      NEW.os_number, NEW.title
    );
    v_link := 'service-orders';

    INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
    SELECT
      p.id,
      v_type,
      v_title,
      v_message,
      v_link,
      jsonb_build_object(
        'service_order_id', NEW.id,
        'os_number', NEW.os_number,
        'status', NEW.status,
        'level', 'warning'
      )
    FROM profiles p
    WHERE p.client_id = NEW.client_id;

    INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
    SELECT
      p.id,
      'os_atualizada',
      'Aguardando confirmação do cliente',
      format('OS %s — %s aguarda confirmação do cliente para faturamento.', NEW.os_number, NEW.title),
      'service-orders',
      jsonb_build_object('service_order_id', NEW.id, 'os_number', NEW.os_number, 'status', NEW.status)
    FROM profiles p
    WHERE p.role = 'gestor';

    RETURN NEW;
  END IF;

  IF NEW.status = 'finalizada' AND OLD.status IS DISTINCT FROM 'finalizada' THEN
    IF NEW.client_service_confirmed_at IS NOT NULL THEN
      v_type := 'os_concluida';
      v_title := 'Serviço confirmado pelo cliente';
      v_message := format('A OS %s — %s foi confirmada. Envie a NF para faturar.', NEW.os_number, NEW.title);

      IF NEW.credenciado_id IS NOT NULL THEN
        INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
        SELECT p.id, v_type, v_title, v_message, 'credenciado-os',
          jsonb_build_object('service_order_id', NEW.id, 'os_number', NEW.os_number, 'status', NEW.status)
        FROM profiles p WHERE p.credenciado_id = NEW.credenciado_id;
      END IF;

      INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
      SELECT p.id, v_type, 'Serviço confirmado',
        format('O cliente confirmou a OS %s — %s.', NEW.os_number, NEW.title),
        'service-orders',
        jsonb_build_object('service_order_id', NEW.id, 'os_number', NEW.os_number, 'status', NEW.status)
      FROM profiles p WHERE p.role = 'gestor';

      INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
      SELECT p.id, 'os_atualizada', 'Serviço confirmado',
        format('Você confirmou a execução da OS %s — %s.', NEW.os_number, NEW.title),
        'service-orders',
        jsonb_build_object('service_order_id', NEW.id, 'os_number', NEW.os_number, 'status', NEW.status)
      FROM profiles p WHERE p.client_id = NEW.client_id;

      RETURN NEW;
    END IF;

    v_type := 'os_concluida';
    v_title := 'Serviço concluído';
    v_message := format('A OS %s — %s foi finalizada.', NEW.os_number, NEW.title);
  ELSIF NEW.status = 'faturada' AND OLD.status IS DISTINCT FROM 'faturada' THEN
    v_type := 'os_faturada';
    v_title := 'OS faturada';
    v_message := format('A OS %s — %s foi faturada (R$ %s).', NEW.os_number, NEW.title, v_valor);
  ELSIF NEW.status = 'paga' AND OLD.status IS DISTINCT FROM 'paga' THEN
    v_type := 'os_paga';
    v_title := 'Pagamento registrado';
    v_message := format('Pagamento da OS %s — %s confirmado (R$ %s).', NEW.os_number, NEW.title, v_valor);
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
  SELECT
    p.id,
    v_type,
    v_title,
    v_message,
    'service-orders',
    jsonb_build_object('service_order_id', NEW.id, 'os_number', NEW.os_number, 'status', NEW.status)
  FROM profiles p
  WHERE p.role = 'gestor';

  INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
  SELECT
    p.id,
    v_type,
    v_title,
    v_message,
    'service-orders',
    jsonb_build_object('service_order_id', NEW.id, 'os_number', NEW.os_number, 'status', NEW.status)
  FROM profiles p
  WHERE p.client_id = NEW.client_id;

  IF NEW.credenciado_id IS NOT NULL AND NEW.status IN ('faturada', 'paga') THEN
    INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
    SELECT
      p.id,
      v_type,
      v_title,
      v_message,
      'credenciado-os',
      jsonb_build_object('service_order_id', NEW.id, 'os_number', NEW.os_number, 'status', NEW.status)
    FROM profiles p
    WHERE p.credenciado_id = NEW.credenciado_id;
  END IF;

  RETURN NEW;
END;
$$;
