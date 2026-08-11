/*
  Torre Forte — RPC para envio de proposta (credenciado convidado ou atribuído)
  Corrige: credenciado convidado via "Direcionar cotação" não podia atualizar status da OS (RLS).
  Também sincroniza OS já existentes com proposta pendente mas status desatualizado.
*/

CREATE OR REPLACE FUNCTION submit_budget_proposal(
  p_service_order_id uuid,
  p_credenciado_id uuid,
  p_total_parts numeric(15,2),
  p_total_services numeric(15,2),
  p_total_labor numeric(15,2),
  p_notes text DEFAULT NULL,
  p_items jsonb DEFAULT '[]'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role user_role;
  v_user_credenciado uuid;
  v_os service_orders%ROWTYPE;
  v_budget_id uuid;
  v_item jsonb;
  v_total numeric(15,2);
BEGIN
  v_role := get_user_role();
  v_user_credenciado := get_user_credenciado_id();

  IF v_role NOT IN ('gestor', 'credenciado') THEN
    RAISE EXCEPTION 'Sem permissão para enviar proposta';
  END IF;

  IF p_credenciado_id IS NULL THEN
    RAISE EXCEPTION 'Credenciado é obrigatório';
  END IF;

  IF v_role = 'credenciado' AND p_credenciado_id IS DISTINCT FROM v_user_credenciado THEN
    RAISE EXCEPTION 'Credenciado inválido para este usuário';
  END IF;

  SELECT * INTO v_os FROM service_orders WHERE id = p_service_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'OS não encontrada';
  END IF;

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
    notes, status, submitted_at
  ) VALUES (
    p_service_order_id, p_credenciado_id,
    p_total_parts, p_total_services, p_total_labor,
    p_notes, 'pendente', now()
  )
  RETURNING id INTO v_budget_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    INSERT INTO budget_items (budget_id, item_type, description, quantity, unit_price)
    VALUES (
      v_budget_id,
      (v_item->>'item_type')::text,
      v_item->>'description',
      COALESCE((v_item->>'quantity')::numeric, 1),
      COALESCE((v_item->>'unit_price')::numeric, 0)
    );
  END LOOP;

  UPDATE service_orders
  SET status = 'aguardando_aprovacao',
      updated_at = now()
  WHERE id = p_service_order_id;

  RETURN v_budget_id;
END;
$$;

GRANT EXECUTE ON FUNCTION submit_budget_proposal(uuid, uuid, numeric, numeric, numeric, text, jsonb) TO authenticated;

-- Corrige OS com proposta pendente mas status ainda em aguardando_orcamento
UPDATE service_orders so
SET status = 'aguardando_aprovacao',
    updated_at = now()
WHERE so.status IN ('aberta', 'aguardando_orcamento')
  AND EXISTS (
    SELECT 1 FROM budgets b
    WHERE b.service_order_id = so.id
      AND b.status = 'pendente'
  );
