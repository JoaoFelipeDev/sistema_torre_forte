-- Credenciado: alerta urgente quando o cliente confirma a execução (enviar NF / faturar).
-- Antes: o trigger usava type os_concluida (não aparecia em Pendências).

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
      -- Credenciado: pendência acionável (enviar NF)
      IF NEW.credenciado_id IS NOT NULL THEN
        INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
        SELECT
          p.id,
          'os_pronta_faturar',
          format('Enviar NF e faturar — %s', NEW.os_number),
          format('A OS %s — %s foi confirmada. Envie a NF para faturar.', NEW.os_number, NEW.title),
          'service-orders',
          jsonb_build_object(
            'service_order_id', NEW.id,
            'os_number', NEW.os_number,
            'status', NEW.status,
            'level', 'critical'
          )
        FROM profiles p
        WHERE p.credenciado_id = NEW.credenciado_id;
      END IF;

      INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
      SELECT p.id, 'os_concluida', 'Serviço confirmado',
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
