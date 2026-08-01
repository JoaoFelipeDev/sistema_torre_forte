/*
  Torre Forte — Notificação in-app quando contrato atinge limiar de empenho
  Dispara ao cruzar 85% (alerta) ou 100% (crítico) do valor contratado.
  Alinhar com VITE_CONTRACT_ALERT_THRESHOLD no frontend (padrão 85).
*/

CREATE OR REPLACE FUNCTION notify_contract_limit_crossing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_threshold numeric := 85;
  v_old_pct numeric;
  v_new_pct numeric;
  v_label text;
  v_saldo numeric(15,2);
  v_title text;
  v_message text;
  v_type text := 'contrato_alerta';
BEGIN
  IF NEW.total_value IS NULL OR NEW.total_value <= 0 THEN
    RETURN NEW;
  END IF;

  v_old_pct := CASE
    WHEN OLD.total_value > 0 THEN (COALESCE(OLD.committed_value, 0) / OLD.total_value) * 100
    ELSE 0
  END;
  v_new_pct := (COALESCE(NEW.committed_value, 0) / NEW.total_value) * 100;
  v_saldo := GREATEST(NEW.total_value - COALESCE(NEW.committed_value, 0), 0);
  v_label := COALESCE(NULLIF(trim(NEW.contract_number), ''), NEW.id::text);

  -- Cruzou limiar de alerta (ex.: 85%)
  IF v_old_pct < v_threshold AND v_new_pct >= v_threshold THEN
    v_title := 'Contrato próximo do limite';
    v_message := format(
      'O contrato %s atingiu %s%% do valor empenhado (limiar: %s%%). Saldo disponível: R$ %s.',
      v_label,
      to_char(v_new_pct, 'FM990D0'),
      to_char(v_threshold, 'FM990D0'),
      to_char(v_saldo, 'FM999G999G990D00')
    );

    INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
    SELECT
      p.id,
      v_type,
      v_title,
      v_message,
      'contracts',
      jsonb_build_object(
        'contract_id', NEW.id,
        'contract_number', NEW.contract_number,
        'pct_committed', round(v_new_pct::numeric, 2),
        'available_balance', v_saldo,
        'level', 'warning'
      )
    FROM profiles p
    WHERE p.role = 'gestor'
       OR (p.role = 'cliente' AND p.client_id = NEW.client_id);
  END IF;

  -- Cruzou 100% empenhado
  IF v_old_pct < 100 AND v_new_pct >= 100 THEN
    v_title := 'Contrato no limite';
    v_message := format(
      'O contrato %s esgotou o saldo contratual (%s%% empenhado).',
      v_label,
      to_char(v_new_pct, 'FM990D0')
    );

    INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
    SELECT
      p.id,
      v_type,
      v_title,
      v_message,
      'contracts',
      jsonb_build_object(
        'contract_id', NEW.id,
        'contract_number', NEW.contract_number,
        'pct_committed', round(v_new_pct::numeric, 2),
        'available_balance', v_saldo,
        'level', 'critical'
      )
    FROM profiles p
    WHERE p.role = 'gestor'
       OR (p.role = 'cliente' AND p.client_id = NEW.client_id);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_contract_limit_notification ON contracts;
CREATE TRIGGER trigger_contract_limit_notification
  AFTER UPDATE OF committed_value, total_value ON contracts
  FOR EACH ROW
  WHEN (
    OLD.committed_value IS DISTINCT FROM NEW.committed_value
    OR OLD.total_value IS DISTINCT FROM NEW.total_value
  )
  EXECUTE FUNCTION notify_contract_limit_crossing();

COMMENT ON FUNCTION notify_contract_limit_crossing() IS
  'Notifica gestores e clientes quando empenho do contrato cruza 85% ou 100%';
