/*
  Meu Negócio — Pedidos avulsos, itens e recibos (gestor)
*/

CREATE TABLE IF NOT EXISTS business_sequences (
  key text PRIMARY KEY,
  last_num integer NOT NULL DEFAULT 0
);

INSERT INTO business_sequences (key, last_num) VALUES ('direct_order', 0), ('receipt', 0)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION next_business_sequence(p_key text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_num integer;
BEGIN
  UPDATE business_sequences SET last_num = last_num + 1 WHERE key = p_key RETURNING last_num INTO v_num;
  IF v_num IS NULL THEN
    INSERT INTO business_sequences (key, last_num) VALUES (p_key, 1)
    ON CONFLICT (key) DO UPDATE SET last_num = business_sequences.last_num + 1
    RETURNING last_num INTO v_num;
  END IF;
  RETURN v_num;
END;
$$;

GRANT EXECUTE ON FUNCTION next_business_sequence(text) TO authenticated;

CREATE TABLE IF NOT EXISTS direct_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  client_name text,
  client_phone text,
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN (
    'rascunho', 'orcamento_enviado', 'aprovado', 'recusado',
    'em_execucao', 'concluido', 'pago'
  )),
  quote_valid_until date,
  discount_amount numeric(15,2) NOT NULL DEFAULT 0,
  subtotal numeric(15,2) NOT NULL DEFAULT 0,
  total numeric(15,2) NOT NULL DEFAULT 0,
  notes text,
  payment_method text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS direct_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  direct_order_id uuid NOT NULL REFERENCES direct_orders(id) ON DELETE CASCADE,
  catalog_item_id uuid REFERENCES catalog_items(id) ON DELETE SET NULL,
  description text NOT NULL,
  quantity numeric(12,3) NOT NULL DEFAULT 1,
  unit_price numeric(15,2) NOT NULL DEFAULT 0,
  total_price numeric(15,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number text NOT NULL UNIQUE,
  direct_order_id uuid NOT NULL REFERENCES direct_orders(id) ON DELETE CASCADE,
  amount numeric(15,2) NOT NULL,
  payment_method text,
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE direct_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE direct_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipts ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_direct_orders_status ON direct_orders(status);
CREATE INDEX IF NOT EXISTS idx_direct_orders_created ON direct_orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_direct_order_items_order ON direct_order_items(direct_order_id);
CREATE INDEX IF NOT EXISTS idx_receipts_order ON receipts(direct_order_id);

CREATE OR REPLACE FUNCTION set_direct_order_number()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.order_number IS NULL OR NEW.order_number = '' THEN
    NEW.order_number := 'PA-' || lpad(next_business_sequence('direct_order')::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_direct_order_number ON direct_orders;
CREATE TRIGGER trg_direct_order_number
  BEFORE INSERT ON direct_orders
  FOR EACH ROW EXECUTE FUNCTION set_direct_order_number();

CREATE OR REPLACE FUNCTION recalc_direct_order_totals(p_order_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_subtotal numeric(15,2);
  v_discount numeric(15,2);
BEGIN
  SELECT COALESCE(SUM(total_price), 0) INTO v_subtotal
  FROM direct_order_items WHERE direct_order_id = p_order_id;

  SELECT discount_amount INTO v_discount FROM direct_orders WHERE id = p_order_id;

  UPDATE direct_orders
  SET subtotal = v_subtotal,
      total = GREATEST(v_subtotal - COALESCE(v_discount, 0), 0),
      updated_at = now()
  WHERE id = p_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION trg_recalc_direct_order_totals()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM recalc_direct_order_totals(COALESCE(NEW.direct_order_id, OLD.direct_order_id));
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_direct_order_items_totals ON direct_order_items;
CREATE TRIGGER trg_direct_order_items_totals
  AFTER INSERT OR UPDATE OR DELETE ON direct_order_items
  FOR EACH ROW EXECUTE FUNCTION trg_recalc_direct_order_totals();

CREATE OR REPLACE FUNCTION create_receipt_for_order(
  p_order_id uuid,
  p_amount numeric,
  p_payment_method text DEFAULT NULL,
  p_payment_date date DEFAULT CURRENT_DATE,
  p_notes text DEFAULT NULL
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_receipt_id uuid;
  v_num integer;
  v_number text;
BEGIN
  IF get_user_role() <> 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestor pode emitir recibo';
  END IF;

  v_num := next_business_sequence('receipt');
  v_number := 'REC-' || lpad(v_num::text, 4, '0');

  INSERT INTO receipts (receipt_number, direct_order_id, amount, payment_method, payment_date, notes)
  VALUES (v_number, p_order_id, p_amount, p_payment_method, p_payment_date, p_notes)
  RETURNING id INTO v_receipt_id;

  UPDATE direct_orders
  SET status = 'pago',
      payment_method = p_payment_method,
      paid_at = now(),
      updated_at = now()
  WHERE id = p_order_id;

  RETURN v_receipt_id;
END;
$$;

GRANT EXECUTE ON FUNCTION recalc_direct_order_totals(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION create_receipt_for_order(uuid, numeric, text, date, text) TO authenticated;

DROP POLICY IF EXISTS "direct_orders_select" ON direct_orders;
CREATE POLICY "direct_orders_select" ON direct_orders FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "direct_orders_insert" ON direct_orders;
CREATE POLICY "direct_orders_insert" ON direct_orders FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "direct_orders_update" ON direct_orders;
CREATE POLICY "direct_orders_update" ON direct_orders FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "direct_orders_delete" ON direct_orders;
CREATE POLICY "direct_orders_delete" ON direct_orders FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "direct_order_items_select" ON direct_order_items;
CREATE POLICY "direct_order_items_select" ON direct_order_items FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "direct_order_items_insert" ON direct_order_items;
CREATE POLICY "direct_order_items_insert" ON direct_order_items FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "direct_order_items_update" ON direct_order_items;
CREATE POLICY "direct_order_items_update" ON direct_order_items FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "direct_order_items_delete" ON direct_order_items;
CREATE POLICY "direct_order_items_delete" ON direct_order_items FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "receipts_select" ON receipts;
CREATE POLICY "receipts_select" ON receipts FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "receipts_insert" ON receipts;
CREATE POLICY "receipts_insert" ON receipts FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "receipts_delete" ON receipts;
CREATE POLICY "receipts_delete" ON receipts FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');
