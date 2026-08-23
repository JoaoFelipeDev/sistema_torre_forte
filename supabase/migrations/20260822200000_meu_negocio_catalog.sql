/*
  Meu Negócio — Catálogo de produtos/serviços (gestor)
*/

CREATE TABLE IF NOT EXISTS catalog_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'servico' CHECK (kind IN ('produto', 'servico')),
  name text NOT NULL,
  description text,
  unit text NOT NULL DEFAULT 'un',
  default_price numeric(15,2) NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE catalog_items ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_catalog_items_kind ON catalog_items(kind);
CREATE INDEX IF NOT EXISTS idx_catalog_items_active ON catalog_items(active);
CREATE INDEX IF NOT EXISTS idx_catalog_items_name ON catalog_items(name);

DROP POLICY IF EXISTS "catalog_items_select" ON catalog_items;
CREATE POLICY "catalog_items_select" ON catalog_items FOR SELECT
  TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "catalog_items_insert" ON catalog_items;
CREATE POLICY "catalog_items_insert" ON catalog_items FOR INSERT
  TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "catalog_items_update" ON catalog_items;
CREATE POLICY "catalog_items_update" ON catalog_items FOR UPDATE
  TO authenticated
  USING (get_user_role() = 'gestor')
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "catalog_items_delete" ON catalog_items;
CREATE POLICY "catalog_items_delete" ON catalog_items FOR DELETE
  TO authenticated
  USING (get_user_role() = 'gestor');
