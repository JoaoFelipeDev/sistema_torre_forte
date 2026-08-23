/*
  Meu Negócio — Despesas categorizadas (gestor)
*/

CREATE TABLE IF NOT EXISTS business_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  description text,
  amount numeric(15,2) NOT NULL DEFAULT 0,
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text,
  supplier text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE business_expenses ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_business_expenses_date ON business_expenses(expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_business_expenses_category ON business_expenses(category);

DROP POLICY IF EXISTS "business_expenses_select" ON business_expenses;
CREATE POLICY "business_expenses_select" ON business_expenses FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "business_expenses_insert" ON business_expenses;
CREATE POLICY "business_expenses_insert" ON business_expenses FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "business_expenses_update" ON business_expenses;
CREATE POLICY "business_expenses_update" ON business_expenses FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "business_expenses_delete" ON business_expenses;
CREATE POLICY "business_expenses_delete" ON business_expenses FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');
