/*
  Corrige regra de transição de status da OS para "finalizada".

  O trigger enforce_service_order_status_rules (migration 23) só aceitava
  OLD.status = 'em_execucao' para permitir NEW.status = 'finalizada'. Porém o
  fluxo de confirmação do cliente (migration 20260824140000) passou a fazer a
  transição aguardando_confirmacao_cliente -> finalizada via
  confirm_os_service_by_client, o que violava essa regra e impedia o cliente
  de aprovar o serviço ("OS só pode ser finalizada a partir do status Em Execução").
*/

CREATE OR REPLACE FUNCTION enforce_service_order_status_rules()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_plan preventive_plans%ROWTYPE;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  -- Em Execução: exige orçamento aprovado e transição a partir de Aprovada
  IF NEW.status = 'em_execucao' THEN
    IF OLD.status IS DISTINCT FROM 'aprovada' THEN
      RAISE EXCEPTION 'OS só pode ir para Em Execução a partir do status Aprovada (após approve_budget e liberação, se aplicável)';
    END IF;
    IF NEW.approved_budget_id IS NULL THEN
      RAISE EXCEPTION 'OS só pode ir para Em Execução após aprovação de orçamento (approved_budget_id ausente)';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM budgets b
      WHERE b.id = NEW.approved_budget_id
        AND b.service_order_id = NEW.id
        AND b.status = 'aprovado'
    ) THEN
      RAISE EXCEPTION 'Orçamento aprovado vinculado à OS não encontrado ou inválido';
    END IF;
  END IF;

  -- Finalizada: exige Em Execução OU Aguardando confirmação do cliente
  -- (fluxo com confirmação: em_execucao -> aguardando_confirmacao_cliente -> finalizada)
  IF NEW.status = 'finalizada' THEN
    IF OLD.status NOT IN ('em_execucao', 'aguardando_confirmacao_cliente') THEN
      RAISE EXCEPTION 'OS só pode ser finalizada a partir do status Em Execução ou Aguardando Confirmação do Cliente';
    END IF;

    IF NEW.preventive_plan_id IS NOT NULL THEN
      SELECT * INTO v_plan FROM preventive_plans WHERE id = NEW.preventive_plan_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Plano preventivo vinculado não encontrado';
      END IF;

      IF v_plan.interval_type IN ('km', 'horas') THEN
        IF NEW.meter_at_completion IS NULL THEN
          RAISE EXCEPTION 'Informe o km/horímetro real na conclusão da OS preventiva';
        END IF;
        IF NEW.meter_at_open IS NOT NULL AND NEW.meter_at_completion < NEW.meter_at_open THEN
          RAISE EXCEPTION 'Km/horímetro na conclusão (%) não pode ser menor que o previsto na abertura (%)',
            NEW.meter_at_completion, NEW.meter_at_open;
        END IF;
      ELSIF v_plan.interval_type = 'dias' THEN
        IF NEW.completion_due_date IS NULL THEN
          RAISE EXCEPTION 'Informe a data de conclusão da manutenção preventiva';
        END IF;
      END IF;
    END IF;

    IF NEW.finished_at IS NULL THEN
      NEW.finished_at := now();
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
