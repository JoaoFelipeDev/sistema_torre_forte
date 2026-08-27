/*
  Descontos de peças e serviços no contrato — aplicados na cotação (item a item).

  - Migra contractual_discount_percent legado para os dois campos
  - submit_budget_proposal grava desconto nos itens; não aplica camada extra no total
*/

ALTER TABLE contracts
  ADD COLUMN IF NOT EXISTS parts_discount_percent numeric(5,2) NOT NULL DEFAULT 0
    CHECK (parts_discount_percent >= 0 AND parts_discount_percent <= 100),
  ADD COLUMN IF NOT EXISTS services_discount_percent numeric(5,2) NOT NULL DEFAULT 0
    CHECK (services_discount_percent >= 0 AND services_discount_percent <= 100);

COMMENT ON COLUMN contracts.parts_discount_percent IS 'Desconto % em peças na cotação (contrato/licitação); oficina não edita';
COMMENT ON COLUMN contracts.services_discount_percent IS 'Desconto % em serviços e M.O. na cotação; oficina não edita';

UPDATE contracts
SET
  parts_discount_percent = COALESCE(contractual_discount_percent, 0),
  services_discount_percent = COALESCE(contractual_discount_percent, 0)
WHERE parts_discount_percent = 0
  AND services_discount_percent = 0
  AND COALESCE(contractual_discount_percent, 0) > 0;

CREATE OR REPLACE FUNCTION budget_net_value(p_budget budgets)
RETURNS numeric(15,2)
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN COALESCE(p_budget.contractual_discount_percent, 0) > 0 THEN round(
      COALESCE(p_budget.total_value, 0)
      * (1 - p_budget.contractual_discount_percent / 100.0)
    , 2)
    ELSE round(COALESCE(p_budget.total_value, 0), 2)
  END;
$$;

CREATE OR REPLACE FUNCTION submit_budget_proposal(
  p_service_order_id uuid,
  p_credenciado_id uuid,
  p_total_parts numeric(15,2),
  p_total_services numeric(15,2),
  p_total_labor numeric(15,2),
  p_notes text DEFAULT NULL,
  p_items jsonb DEFAULT '[]'::jsonb,
  p_meta jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_os service_orders%ROWTYPE;
  v_budget_id uuid;
  v_total numeric(15,2);
  v_item jsonb;
  v_role user_role;
  v_user_credenciado uuid;
BEGIN
  v_role := get_user_role();
  v_user_credenciado := get_user_credenciado_id();

  IF v_role NOT IN ('gestor', 'credenciado') THEN
    RAISE EXCEPTION 'Sem permissão para enviar proposta';
  END IF;
  IF p_credenciado_id IS NULL THEN RAISE EXCEPTION 'Credenciado é obrigatório'; END IF;
  IF v_role = 'credenciado' AND p_credenciado_id IS DISTINCT FROM v_user_credenciado THEN
    RAISE EXCEPTION 'Credenciado inválido para este usuário';
  END IF;

  SELECT * INTO v_os FROM service_orders WHERE id = p_service_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'OS não encontrada'; END IF;

  IF v_role = 'credenciado' THEN
    IF v_os.credenciado_id IS DISTINCT FROM p_credenciado_id
       AND NOT credenciado_invited_to_os(p_service_order_id) THEN
      RAISE EXCEPTION 'Você não está autorizado a enviar proposta para esta OS';
    END IF;
  END IF;

  IF v_os.status NOT IN (
    'aberta', 'em_analise', 'aguardando_diagnostico',
    'aguardando_orcamento', 'aguardando_aprovacao'
  ) THEN
    RAISE EXCEPTION 'OS não está aberta para cotação (status: %)', v_os.status;
  END IF;

  IF EXISTS (
    SELECT 1 FROM budgets b
    WHERE b.service_order_id = p_service_order_id
      AND b.credenciado_id = p_credenciado_id
      AND b.status IN ('pendente', 'aprovado')
  ) THEN
    RAISE EXCEPTION 'Já existe proposta deste credenciado para esta OS';
  END IF;

  v_total := COALESCE(p_total_parts, 0) + COALESCE(p_total_services, 0) + COALESCE(p_total_labor, 0);
  IF v_total <= 0 THEN
    RAISE EXCEPTION 'Valor total da proposta deve ser maior que zero';
  END IF;

  INSERT INTO budgets (
    service_order_id, credenciado_id,
    total_parts, total_services, total_labor,
    notes, status, submitted_at,
    delivery_days, valid_until, start_forecast, contractual_discount_percent
  ) VALUES (
    p_service_order_id, p_credenciado_id,
    p_total_parts, p_total_services, p_total_labor,
    p_notes, 'pendente', now(),
    NULLIF(p_meta->>'delivery_days', '')::integer,
    NULLIF(p_meta->>'valid_until', '')::date,
    NULLIF(p_meta->>'start_forecast', '')::date,
    0
  )
  RETURNING id INTO v_budget_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    INSERT INTO budget_items (
      budget_id, item_type, description, quantity, unit_price,
      sku, brand, category, origin, discount_percent,
      labor_minutes, hourly_rate, warranty_months, warranty_km
    ) VALUES (
      v_budget_id,
      (v_item->>'item_type')::text,
      v_item->>'description',
      COALESCE((v_item->>'quantity')::numeric, 1),
      COALESCE((v_item->>'unit_price')::numeric, 0),
      NULLIF(v_item->>'sku', ''),
      NULLIF(v_item->>'brand', ''),
      NULLIF(v_item->>'category', ''),
      NULLIF(v_item->>'origin', ''),
      COALESCE((v_item->>'discount_percent')::numeric, 0),
      NULLIF(v_item->>'labor_minutes', '')::integer,
      NULLIF(v_item->>'hourly_rate', '')::numeric,
      NULLIF(v_item->>'warranty_months', '')::integer,
      NULLIF(v_item->>'warranty_km', '')::integer
    );
  END LOOP;

  UPDATE service_orders
  SET status = 'aguardando_aprovacao', updated_at = now()
  WHERE id = p_service_order_id;

  RETURN v_budget_id;
END;
$$;

GRANT EXECUTE ON FUNCTION submit_budget_proposal(uuid, uuid, numeric, numeric, numeric, text, jsonb, jsonb) TO authenticated;
