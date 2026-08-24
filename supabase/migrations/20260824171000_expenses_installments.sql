/*
  Despesas parceladas + status pago/pendente
*/

CREATE TABLE IF NOT EXISTS expense_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  description text NOT NULL,
  category text NOT NULL,
  supplier text,
  payment_method text,
  installment_amount numeric(15,2) NOT NULL DEFAULT 0,
  installment_count int NOT NULL CHECK (installment_count > 0),
  first_due_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE expense_series ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_expense_series_first_due ON expense_series(first_due_date DESC);

DROP POLICY IF EXISTS "expense_series_select" ON expense_series;
CREATE POLICY "expense_series_select" ON expense_series FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "expense_series_insert" ON expense_series;
CREATE POLICY "expense_series_insert" ON expense_series FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "expense_series_update" ON expense_series;
CREATE POLICY "expense_series_update" ON expense_series FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "expense_series_delete" ON expense_series;
CREATE POLICY "expense_series_delete" ON expense_series FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

ALTER TABLE business_expenses
  ADD COLUMN IF NOT EXISTS series_id uuid REFERENCES expense_series(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS installment_number int,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'paga')),
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS paid_notes text;

CREATE INDEX IF NOT EXISTS idx_business_expenses_status ON business_expenses(status);
CREATE INDEX IF NOT EXISTS idx_business_expenses_series ON business_expenses(series_id);

UPDATE business_expenses
SET status = 'paga',
    paid_at = COALESCE(paid_at, expense_date::timestamptz)
WHERE status IS DISTINCT FROM 'paga' OR paid_at IS NULL;

CREATE OR REPLACE FUNCTION create_expense_series(
  p_description text,
  p_category text,
  p_supplier text DEFAULT NULL,
  p_payment_method text DEFAULT NULL,
  p_installment_amount numeric DEFAULT 0,
  p_installment_count int DEFAULT 1,
  p_first_due_date date DEFAULT CURRENT_DATE
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_series_id uuid;
  v_i int;
  v_due date;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() <> 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestores podem criar despesas parceladas';
  END IF;

  IF p_installment_count IS NULL OR p_installment_count < 1 THEN
    RAISE EXCEPTION 'Número de parcelas inválido';
  END IF;

  IF p_installment_amount IS NULL OR p_installment_amount <= 0 THEN
    RAISE EXCEPTION 'Valor da parcela inválido';
  END IF;

  INSERT INTO expense_series (
    description, category, supplier, payment_method,
    installment_amount, installment_count, first_due_date
  ) VALUES (
    TRIM(p_description),
    TRIM(p_category),
    NULLIF(TRIM(COALESCE(p_supplier, '')), ''),
    NULLIF(TRIM(COALESCE(p_payment_method, '')), ''),
    p_installment_amount,
    p_installment_count,
    p_first_due_date
  )
  RETURNING id INTO v_series_id;

  FOR v_i IN 1..p_installment_count LOOP
    v_due := (p_first_due_date + ((v_i - 1) || ' months')::interval)::date;
    INSERT INTO business_expenses (
      category, description, amount, expense_date,
      payment_method, supplier, series_id, installment_number, status
    ) VALUES (
      TRIM(p_category),
      TRIM(p_description) || ' (' || v_i || '/' || p_installment_count || ')',
      p_installment_amount,
      v_due,
      NULLIF(TRIM(COALESCE(p_payment_method, '')), ''),
      NULLIF(TRIM(COALESCE(p_supplier, '')), ''),
      v_series_id,
      v_i,
      'pendente'
    );
  END LOOP;

  RETURN v_series_id;
END;
$$;

CREATE OR REPLACE FUNCTION mark_expense_paid(
  p_expense_id uuid,
  p_paid_at date DEFAULT CURRENT_DATE,
  p_payment_method text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_expense business_expenses%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() <> 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestores podem registrar baixa de despesa';
  END IF;

  SELECT * INTO v_expense FROM business_expenses WHERE id = p_expense_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Despesa não encontrada';
  END IF;

  IF v_expense.status = 'paga' THEN
    RAISE EXCEPTION 'Despesa já está marcada como paga';
  END IF;

  UPDATE business_expenses
  SET status = 'paga',
      paid_at = COALESCE(p_paid_at, CURRENT_DATE)::timestamptz,
      payment_method = COALESCE(NULLIF(TRIM(COALESCE(p_payment_method, '')), ''), payment_method),
      paid_notes = NULLIF(TRIM(COALESCE(p_notes, '')), ''),
      updated_at = now()
  WHERE id = p_expense_id;

  RETURN jsonb_build_object('success', true, 'expense_id', p_expense_id);
END;
$$;

GRANT EXECUTE ON FUNCTION create_expense_series(text, text, text, text, numeric, int, date) TO authenticated;
GRANT EXECUTE ON FUNCTION mark_expense_paid(uuid, date, text, text) TO authenticated;
