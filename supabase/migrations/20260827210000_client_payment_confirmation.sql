/*
  Pagamento pelo cliente com comprovante + validação do gestor
  Fluxo: faturada → (cliente anexa comprovante) → aguardando_validacao_pagamento
         → (gestor valida) → paga
         → (gestor rejeita) → faturada
*/

ALTER TYPE os_status ADD VALUE IF NOT EXISTS 'aguardando_validacao_pagamento';
ALTER TYPE os_attachment_category ADD VALUE IF NOT EXISTS 'comprovante_pagamento';

ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS client_payment_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS client_payment_submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS client_paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS client_payment_method text,
  ADD COLUMN IF NOT EXISTS client_payment_reference text,
  ADD COLUMN IF NOT EXISTS client_payment_notes text,
  ADD COLUMN IF NOT EXISTS client_payment_rejected_at timestamptz,
  ADD COLUMN IF NOT EXISTS client_payment_rejected_reason text;

COMMENT ON COLUMN service_orders.client_payment_submitted_at IS 'Quando o cliente enviou o comprovante de pagamento';
COMMENT ON COLUMN service_orders.client_payment_submitted_by IS 'Usuário cliente que enviou o comprovante';
COMMENT ON COLUMN service_orders.client_paid_at IS 'Data do pagamento informada pelo cliente';
COMMENT ON COLUMN service_orders.client_payment_method IS 'Forma de pagamento informada pelo cliente';
COMMENT ON COLUMN service_orders.client_payment_reference IS 'Referência/identificador do pagamento informado pelo cliente';
COMMENT ON COLUMN service_orders.client_payment_notes IS 'Observações do cliente sobre o pagamento';
COMMENT ON COLUMN service_orders.client_payment_rejected_at IS 'Quando o gestor rejeitou o comprovante';
COMMENT ON COLUMN service_orders.client_payment_rejected_reason IS 'Motivo da rejeição do comprovante pelo gestor';

-- Cliente pode remover o próprio comprovante (antes de enviar / após rejeição)
DROP POLICY IF EXISTS "os_attachments_delete" ON service_order_attachments;
CREATE POLICY "os_attachments_delete" ON service_order_attachments FOR DELETE TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR (uploaded_by = auth.uid() AND get_user_role() = 'credenciado')
    OR (
      uploaded_by = auth.uid()
      AND get_user_role() = 'cliente'
      AND category::text = 'comprovante_pagamento'
    )
  );

DROP POLICY IF EXISTS "os_attachments_storage_delete" ON storage.objects;
CREATE POLICY "os_attachments_storage_delete" ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'os-attachments'
    AND get_user_role() IN ('gestor', 'credenciado', 'cliente')
    AND user_can_access_os((split_part(name, '/', 1))::uuid)
  );

-- Cliente declara pagamento e anexa comprovante
CREATE OR REPLACE FUNCTION submit_os_client_payment(
  p_os_id uuid,
  p_paid_at timestamptz DEFAULT now(),
  p_payment_method text DEFAULT NULL,
  p_payment_reference text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_client_id uuid;
  v_os service_orders%ROWTYPE;
  v_proof_count integer;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() <> 'cliente' THEN
    RAISE EXCEPTION 'Apenas o cliente pode declarar o pagamento da OS';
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

  IF v_os.status <> 'faturada' THEN
    RAISE EXCEPTION 'Somente OS faturadas podem receber declaração de pagamento (status atual: %)', v_os.status;
  END IF;

  SELECT COUNT(*) INTO v_proof_count
  FROM service_order_attachments
  WHERE service_order_id = p_os_id
    AND category::text = 'comprovante_pagamento';

  IF v_proof_count < 1 THEN
    RAISE EXCEPTION 'Anexe o comprovante de pagamento antes de enviar';
  END IF;

  UPDATE service_orders
  SET status = 'aguardando_validacao_pagamento',
      client_payment_submitted_at = now(),
      client_payment_submitted_by = v_user,
      client_paid_at = COALESCE(p_paid_at, now()),
      client_payment_method = NULLIF(TRIM(COALESCE(p_payment_method, '')), ''),
      client_payment_reference = NULLIF(TRIM(COALESCE(p_payment_reference, '')), ''),
      client_payment_notes = NULLIF(TRIM(COALESCE(p_notes, '')), ''),
      client_payment_rejected_at = NULL,
      client_payment_rejected_reason = NULL,
      updated_at = now()
  WHERE id = p_os_id;

  RETURN jsonb_build_object(
    'success', true,
    'service_order_id', p_os_id,
    'status', 'aguardando_validacao_pagamento'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION submit_os_client_payment(uuid, timestamptz, text, text, text) TO authenticated;

-- Gestor aprova o comprovante → OS paga
CREATE OR REPLACE FUNCTION validate_os_client_payment(p_os_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_os service_orders%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() <> 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestores podem validar o pagamento da OS';
  END IF;

  SELECT * INTO v_os FROM service_orders WHERE id = p_os_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ordem de serviço não encontrada';
  END IF;

  IF v_os.status <> 'aguardando_validacao_pagamento' THEN
    RAISE EXCEPTION 'Somente OS com comprovante enviado podem ser validadas (status atual: %)', v_os.status;
  END IF;

  UPDATE service_orders
  SET status = 'paga',
      paid_at = COALESCE(client_paid_at, now()),
      payment_method = client_payment_method,
      payment_reference = client_payment_reference,
      payment_notes = client_payment_notes,
      paid_by = auth.uid(),
      updated_at = now()
  WHERE id = p_os_id;

  RETURN jsonb_build_object(
    'success', true,
    'service_order_id', p_os_id,
    'status', 'paga'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION validate_os_client_payment(uuid) TO authenticated;

-- Gestor rejeita o comprovante → volta para faturada
CREATE OR REPLACE FUNCTION reject_os_client_payment(
  p_os_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_os service_orders%ROWTYPE;
  v_reason text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() <> 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestores podem rejeitar o comprovante de pagamento';
  END IF;

  v_reason := NULLIF(TRIM(COALESCE(p_reason, '')), '');
  IF v_reason IS NULL THEN
    RAISE EXCEPTION 'Informe o motivo da rejeição do comprovante';
  END IF;

  SELECT * INTO v_os FROM service_orders WHERE id = p_os_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ordem de serviço não encontrada';
  END IF;

  IF v_os.status <> 'aguardando_validacao_pagamento' THEN
    RAISE EXCEPTION 'Somente OS com comprovante enviado podem ter o pagamento rejeitado (status atual: %)', v_os.status;
  END IF;

  UPDATE service_orders
  SET status = 'faturada',
      client_payment_rejected_at = now(),
      client_payment_rejected_reason = v_reason,
      updated_at = now()
  WHERE id = p_os_id;

  RETURN jsonb_build_object(
    'success', true,
    'service_order_id', p_os_id,
    'status', 'faturada'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION reject_os_client_payment(uuid, text) TO authenticated;

-- Notificações de marco de status (inclui fluxo de pagamento do cliente)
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
  v_reason text;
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

  -- Rejeição de comprovante: faturada vinda de aguardando_validacao_pagamento
  ELSIF NEW.status = 'faturada'
        AND OLD.status = 'aguardando_validacao_pagamento' THEN
    v_reason := COALESCE(NEW.client_payment_rejected_reason, 'Comprovante rejeitado');

    INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
    SELECT
      p.id,
      'os_pagamento_rejeitado',
      'Comprovante rejeitado — reenvie o pagamento',
      format(
        'O comprovante da OS %s — %s foi rejeitado. Motivo: %s. Anexe um novo comprovante e envie novamente.',
        NEW.os_number, NEW.title, v_reason
      ),
      'service-orders',
      jsonb_build_object(
        'service_order_id', NEW.id,
        'os_number', NEW.os_number,
        'status', NEW.status,
        'level', 'critical',
        'rejected_reason', v_reason
      )
    FROM profiles p
    WHERE p.client_id = NEW.client_id;

    INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
    SELECT
      p.id,
      'os_atualizada',
      'Comprovante rejeitado',
      format('Comprovante da OS %s rejeitado. Cliente deve reenviar. Motivo: %s.', NEW.os_number, v_reason),
      'service-orders',
      jsonb_build_object('service_order_id', NEW.id, 'os_number', NEW.os_number, 'status', NEW.status)
    FROM profiles p
    WHERE p.role = 'gestor';

    RETURN NEW;

  -- NF enviada: gestor/credenciado informativo; cliente acionável (pagar)
  ELSIF NEW.status = 'faturada' AND OLD.status IS DISTINCT FROM 'faturada' THEN
    v_type := 'os_faturada';
    v_title := 'OS faturada';
    v_message := format('A OS %s — %s foi faturada (R$ %s).', NEW.os_number, NEW.title, v_valor);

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
      'os_aguardando_pagamento',
      'Pague a nota fiscal',
      format(
        'A OS %s — %s foi faturada (R$ %s). Pague e anexe o comprovante para validação.',
        NEW.os_number, NEW.title, v_valor
      ),
      'service-orders',
      jsonb_build_object(
        'service_order_id', NEW.id,
        'os_number', NEW.os_number,
        'status', NEW.status,
        'level', 'critical'
      )
    FROM profiles p
    WHERE p.client_id = NEW.client_id;

    IF NEW.credenciado_id IS NOT NULL THEN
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

  -- Cliente enviou comprovante
  ELSIF NEW.status = 'aguardando_validacao_pagamento'
        AND OLD.status IS DISTINCT FROM 'aguardando_validacao_pagamento' THEN
    INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
    SELECT
      p.id,
      'os_pagamento_enviado',
      'Validar comprovante de pagamento',
      format(
        'O cliente enviou o comprovante da OS %s — %s (R$ %s). Revise e aprove ou rejeite.',
        NEW.os_number, NEW.title, v_valor
      ),
      'service-orders',
      jsonb_build_object(
        'service_order_id', NEW.id,
        'os_number', NEW.os_number,
        'status', NEW.status,
        'level', 'critical'
      )
    FROM profiles p
    WHERE p.role = 'gestor';

    INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
    SELECT
      p.id,
      'os_atualizada',
      'Comprovante enviado',
      format(
        'Você enviou o comprovante da OS %s — %s. Aguarde a validação do gestor.',
        NEW.os_number, NEW.title
      ),
      'service-orders',
      jsonb_build_object('service_order_id', NEW.id, 'os_number', NEW.os_number, 'status', NEW.status)
    FROM profiles p
    WHERE p.client_id = NEW.client_id;

    RETURN NEW;

  ELSIF NEW.status = 'paga' AND OLD.status IS DISTINCT FROM 'paga' THEN
    v_type := 'os_paga';
    v_title := 'Pagamento registrado';
    v_message := format('Pagamento da OS %s — %s confirmado (R$ %s).', NEW.os_number, NEW.title, v_valor);
  ELSE
    RETURN NEW;
  END IF;

  -- Bloco genérico: finalizada (sem confirmação) e paga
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

  IF NEW.credenciado_id IS NOT NULL AND NEW.status = 'paga' THEN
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
