/*
  Torre Forte — Notificações: preventiva vencendo + marcos de OS (concluída, faturada, paga)
  Complementa notificações do app (os-workflow.ts) com trigger DB para planos preventivos.
*/

-- Marco de OS via trigger (evita perder evento se status mudar fora do client)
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
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  v_valor := to_char(COALESCE(NEW.approved_value, 0), 'FM999G999G990D00');

  IF NEW.status = 'finalizada' AND OLD.status IS DISTINCT FROM 'finalizada' THEN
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

  -- Gestores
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

  -- Cliente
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

  -- Credenciado (conclusão e pagamento)
  IF NEW.credenciado_id IS NOT NULL AND NEW.status IN ('finalizada', 'paga') THEN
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

DROP TRIGGER IF EXISTS trigger_os_status_milestone_notify ON service_orders;
CREATE TRIGGER trigger_os_status_milestone_notify
  AFTER UPDATE OF status ON service_orders
  FOR EACH ROW
  EXECUTE FUNCTION notify_os_status_milestone();

-- Preventiva vencendo (data) — dispara ao cadastrar/atualizar plano com vencimento em até 7 dias
CREATE OR REPLACE FUNCTION notify_preventive_plan_due()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title text := 'Preventiva vencendo';
  v_message text;
  v_due_label text;
BEGIN
  IF NOT NEW.active OR NEW.next_due_date IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.next_due_date > (CURRENT_DATE + INTERVAL '7 days') THEN
    RETURN NEW;
  END IF;

  -- Evita re-notificar se a data de vencimento não mudou
  IF TG_OP = 'UPDATE'
    AND OLD.next_due_date IS NOT DISTINCT FROM NEW.next_due_date
    AND OLD.active IS NOT DISTINCT FROM NEW.active
    AND OLD.title IS NOT DISTINCT FROM NEW.title
  THEN
    RETURN NEW;
  END IF;

  v_due_label := to_char(NEW.next_due_date, 'DD/MM/YYYY');
  IF NEW.next_due_date < CURRENT_DATE THEN
    v_message := format('Plano "%s" está atrasado (vencimento: %s).', NEW.title, v_due_label);
  ELSE
    v_message := format('Plano "%s" vence em %s.', NEW.title, v_due_label);
  END IF;

  INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
  SELECT
    p.id,
    'preventiva_vencendo',
    v_title,
    v_message,
    'vehicles',
    jsonb_build_object(
      'preventive_plan_id', NEW.id,
      'client_id', NEW.client_id,
      'next_due_date', NEW.next_due_date,
      'asset_type', NEW.asset_type
    )
  FROM profiles p
  WHERE p.role = 'gestor' OR p.client_id = NEW.client_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_preventive_plan_due_notify ON preventive_plans;
CREATE TRIGGER trigger_preventive_plan_due_notify
  AFTER INSERT OR UPDATE OF next_due_date, active, title ON preventive_plans
  FOR EACH ROW
  EXECUTE FUNCTION notify_preventive_plan_due();
