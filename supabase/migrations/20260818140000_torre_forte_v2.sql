/*
  Torre Forte v2 — pagamento oficina, contrato/termo, cotação do órgão, retenção
*/

-- Credenciado: taxa Torre, prazo após fechamento, taxa de cadastro, aceite
ALTER TABLE credenciados
  ADD COLUMN IF NOT EXISTS torre_fee_percent numeric(5,2) NOT NULL DEFAULT 0
    CHECK (torre_fee_percent >= 0 AND torre_fee_percent <= 35),
  ADD COLUMN IF NOT EXISTS payment_days_after_close integer NOT NULL DEFAULT 45
    CHECK (payment_days_after_close IN (15, 30, 45, 60)),
  ADD COLUMN IF NOT EXISTS cadastro_fee numeric(15,2) NOT NULL DEFAULT 0
    CHECK (cadastro_fee >= 0),
  ADD COLUMN IF NOT EXISTS agreement_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS agreement_accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN credenciados.torre_fee_percent IS 'Taxa de intermediação da Torre (0–35%) sobre o orçamento bruto aprovado';
COMMENT ON COLUMN credenciados.payment_days_after_close IS 'Dias corridos após o fechamento do mês (dia 30) para pagar a oficina';
COMMENT ON COLUMN credenciados.cadastro_fee IS 'Taxa de manutenção de cadastro descontada no extrato do mês com movimento';

-- Contrato do cliente (órgão): desconto da licitação + retenção de impostos
ALTER TABLE contracts
  ADD COLUMN IF NOT EXISTS contractual_discount_percent numeric(5,2) NOT NULL DEFAULT 0
    CHECK (contractual_discount_percent >= 0 AND contractual_discount_percent <= 100),
  ADD COLUMN IF NOT EXISTS tax_withholding boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN contracts.contractual_discount_percent IS 'Desconto da licitação aplicado na cotação; oficina não edita';
COMMENT ON COLUMN contracts.tax_withholding IS 'Destinatário retém impostos federais (IR/PIS etc.) — aviso na NF';

-- Cabeçalho da proposta
ALTER TABLE budgets
  ADD COLUMN IF NOT EXISTS delivery_days integer,
  ADD COLUMN IF NOT EXISTS valid_until date,
  ADD COLUMN IF NOT EXISTS start_forecast date,
  ADD COLUMN IF NOT EXISTS contractual_discount_percent numeric(5,2) NOT NULL DEFAULT 0;

-- Itens no padrão do órgão
ALTER TABLE budget_items
  ADD COLUMN IF NOT EXISTS sku text,
  ADD COLUMN IF NOT EXISTS brand text,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS origin text,
  ADD COLUMN IF NOT EXISTS discount_percent numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS labor_minutes integer,
  ADD COLUMN IF NOT EXISTS hourly_rate numeric(15,2),
  ADD COLUMN IF NOT EXISTS warranty_months integer,
  ADD COLUMN IF NOT EXISTS warranty_km integer;

-- Categorias de anexo do credenciado
DO $$ BEGIN
  ALTER TYPE credenciado_doc_category ADD VALUE IF NOT EXISTS 'contrato';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TYPE credenciado_doc_category ADD VALUE IF NOT EXISTS 'termo_adesao';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Data prevista: último dia do mês da NF + prazo do credenciado
DROP FUNCTION IF EXISTS compute_os_payment_due_date(uuid, timestamptz);

CREATE OR REPLACE FUNCTION compute_os_payment_due_date(
  p_credenciado_id uuid,
  p_from timestamptz DEFAULT now()
)
RETURNS date
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT (
    (date_trunc('month', COALESCE(p_from, now())) + interval '1 month' - interval '1 day')::date
    + COALESCE(
      (SELECT payment_days_after_close FROM credenciados WHERE id = p_credenciado_id),
      45
    )
  )::date;
$$;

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
      NEW.payment_due_date := compute_os_payment_due_date(NEW.credenciado_id, NEW.invoiced_at);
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

-- Recalcula OS já faturadas sem data ou com regra antiga
UPDATE service_orders so
SET payment_due_date = compute_os_payment_due_date(so.credenciado_id, COALESCE(so.invoiced_at, so.updated_at, now()))
WHERE so.status IN ('faturada', 'paga')
  AND so.credenciado_id IS NOT NULL;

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
    SET status = 'finalizada', finished_at = COALESCE(finished_at, now()), updated_at = now()
    WHERE id = p_os_id;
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

GRANT EXECUTE ON FUNCTION compute_os_payment_due_date(uuid, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION submit_os_invoice(uuid, text) TO authenticated;

-- Oficina atualiza só dados bancários / contato do próprio cadastro
CREATE OR REPLACE FUNCTION update_own_credenciado_profile(p_patch jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  v_id := get_user_credenciado_id();
  IF get_user_role() IS DISTINCT FROM 'credenciado' OR v_id IS NULL THEN
    RAISE EXCEPTION 'Apenas o credenciado pode atualizar o próprio cadastro';
  END IF;

  UPDATE credenciados SET
    phone = COALESCE(NULLIF(p_patch->>'phone', ''), phone),
    contact_name = COALESCE(NULLIF(p_patch->>'contact_name', ''), contact_name),
    email = COALESCE(NULLIF(p_patch->>'email', ''), email),
    address = COALESCE(NULLIF(p_patch->>'address', ''), address),
    city = COALESCE(NULLIF(p_patch->>'city', ''), city),
    state = COALESCE(NULLIF(p_patch->>'state', ''), state),
    payment_methods = COALESCE(NULLIF(p_patch->>'payment_methods', ''), payment_methods),
    pix_key = COALESCE(NULLIF(p_patch->>'pix_key', ''), pix_key),
    bank_name = COALESCE(NULLIF(p_patch->>'bank_name', ''), bank_name),
    bank_agency = COALESCE(NULLIF(p_patch->>'bank_agency', ''), bank_agency),
    bank_account = COALESCE(NULLIF(p_patch->>'bank_account', ''), bank_account),
    bank_account_type = COALESCE(NULLIF(p_patch->>'bank_account_type', ''), bank_account_type),
    updated_at = now()
  WHERE id = v_id;
END;
$$;

CREATE OR REPLACE FUNCTION accept_credenciado_agreement()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  v_id := get_user_credenciado_id();
  IF get_user_role() IS DISTINCT FROM 'credenciado' OR v_id IS NULL THEN
    RAISE EXCEPTION 'Apenas o credenciado pode aceitar o termo';
  END IF;
  UPDATE credenciados
  SET agreement_accepted_at = COALESCE(agreement_accepted_at, now()),
      agreement_accepted_by = COALESCE(agreement_accepted_by, auth.uid()),
      updated_at = now()
  WHERE id = v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION update_own_credenciado_profile(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION accept_credenciado_agreement() TO authenticated;

DROP FUNCTION IF EXISTS submit_budget_proposal(uuid, uuid, numeric, numeric, numeric, text, jsonb);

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
  v_role user_role;
  v_user_credenciado uuid;
  v_os service_orders%ROWTYPE;
  v_budget_id uuid;
  v_item jsonb;
  v_total numeric(15,2);
  v_discount numeric(5,2);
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

  SELECT COALESCE(contractual_discount_percent, 0) INTO v_discount
  FROM contracts WHERE id = v_os.contract_id;
  v_discount := COALESCE(v_discount, 0);

  v_total := COALESCE(p_total_parts, 0) + COALESCE(p_total_services, 0) + COALESCE(p_total_labor, 0);
  IF v_total <= 0 THEN
    RAISE EXCEPTION 'Valor total da proposta deve ser maior que zero';
  END IF;
  IF round(v_total * (1 - v_discount / 100.0), 2) <= 0 THEN
    RAISE EXCEPTION 'Valor líquido após desconto contratual deve ser maior que zero';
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
    v_discount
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

CREATE OR REPLACE FUNCTION budget_net_value(p_budget budgets)
RETURNS numeric(15,2)
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT round(
    COALESCE(p_budget.total_value, 0)
    * (1 - COALESCE(p_budget.contractual_discount_percent, 0) / 100.0)
  , 2);
$$;

CREATE OR REPLACE FUNCTION approve_budget(p_budget_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_budget budgets%ROWTYPE;
  v_contract_id uuid;
  v_os_client_id uuid;
  v_saldo numeric(15,2);
  v_block boolean;
  v_user uuid;
  v_role user_role;
  v_amount numeric(15,2);
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado'; END IF;

  v_role := get_user_role();
  IF v_role NOT IN ('gestor', 'cliente') THEN
    RAISE EXCEPTION 'Apenas gestores ou clientes podem aprovar orçamentos';
  END IF;

  SELECT * INTO v_budget FROM budgets WHERE id = p_budget_id FOR UPDATE;
  IF NOT FOUND OR v_budget.status != 'pendente' THEN
    RAISE EXCEPTION 'Orçamento não encontrado ou já processado';
  END IF;

  v_amount := budget_net_value(v_budget);

  SELECT so.contract_id, so.client_id
  INTO v_contract_id, v_os_client_id
  FROM service_orders so WHERE so.id = v_budget.service_order_id;

  IF v_role = 'cliente' AND v_os_client_id IS DISTINCT FROM get_user_client_id() THEN
    RAISE EXCEPTION 'Você não pode aprovar orçamentos de outro cliente';
  END IF;

  SELECT (total_value - committed_value), block_overdraft
  INTO v_saldo, v_block
  FROM contracts WHERE id = v_contract_id FOR UPDATE;

  IF v_block AND v_saldo < v_amount THEN
    RAISE EXCEPTION 'Este orçamento excede o saldo disponível em R$ %', to_char(v_saldo - v_amount, 'FM999G999G990D00');
  END IF;

  UPDATE budgets
  SET status = 'aprovado', reviewed_at = now(), reviewed_by = v_user, updated_at = now()
  WHERE id = p_budget_id;

  UPDATE budgets
  SET status = 'reprovado',
      rejection_reason = 'Outra proposta foi escolhida pelo cliente',
      reviewed_at = now(),
      reviewed_by = v_user,
      updated_at = now()
  WHERE service_order_id = v_budget.service_order_id
    AND id != p_budget_id
    AND status = 'pendente';

  UPDATE contracts
  SET committed_value = committed_value + v_amount, updated_at = now()
  WHERE id = v_contract_id;

  UPDATE service_orders
  SET credenciado_id = v_budget.credenciado_id,
      approved_value = v_amount,
      approved_budget_id = p_budget_id,
      approved_at = now(),
      status = CASE WHEN v_role = 'cliente' THEN 'aguardando_liberacao'::os_status ELSE 'aprovada'::os_status END,
      execution_deadline = NULL,
      released_at = NULL,
      released_by = NULL,
      updated_at = now()
  WHERE id = v_budget.service_order_id;

  INSERT INTO financial_transactions
    (contract_id, budget_id, service_order_id, transaction_type, amount, balance_before, balance_after, created_by)
  VALUES
    (v_contract_id, p_budget_id, v_budget.service_order_id, 'empenho', v_amount,
     v_saldo, v_saldo - v_amount, v_user);

  RETURN jsonb_build_object(
    'success', true,
    'balance_before', v_saldo,
    'balance_after', v_saldo - v_amount,
    'amount', v_amount
  );
END;
$$;

GRANT EXECUTE ON FUNCTION approve_budget(uuid) TO authenticated;
