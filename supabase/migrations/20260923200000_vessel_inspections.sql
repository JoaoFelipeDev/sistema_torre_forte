/*
  Meu Negócio — Checklist de inspeção de embarcação (gestor)
  Cada inspeção é um registro histórico (não sobrescreve a anterior).
  Categorias/itens do template ficam snapshotados em vessel_inspection_items.
*/

CREATE TABLE IF NOT EXISTS vessel_inspections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vessel_id uuid NOT NULL REFERENCES vessels(id) ON DELETE RESTRICT,
  inspector_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  inspector_name text NOT NULL,
  inspection_date date NOT NULL DEFAULT CURRENT_DATE,
  inspection_time time NOT NULL DEFAULT CURRENT_TIME,
  location text,
  hour_meter numeric(12,2),
  previous_inspection_date date,
  vessel_name text NOT NULL,
  registration_number text,
  vessel_type text,
  owner_name text,
  status text NOT NULL DEFAULT 'rascunho'
    CHECK (status IN ('rascunho', 'finalizada')),
  final_result text
    CHECK (final_result IS NULL OR final_result IN ('aprovada', 'aprovada_ressalvas', 'reprovada')),
  general_observation text,
  finalized_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS vessel_inspection_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id uuid NOT NULL REFERENCES vessel_inspections(id) ON DELETE CASCADE,
  category_key text NOT NULL,
  category_label text NOT NULL,
  item_key text NOT NULL,
  item_label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  -- Status aberto a expansão futura (migration altera o CHECK).
  status text CHECK (status IS NULL OR status IN ('ok', 'nok', 'na')),
  observation text,
  photo_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (inspection_id, item_key)
);

CREATE INDEX IF NOT EXISTS idx_vessel_inspections_vessel ON vessel_inspections(vessel_id);
CREATE INDEX IF NOT EXISTS idx_vessel_inspections_date ON vessel_inspections(inspection_date DESC);
CREATE INDEX IF NOT EXISTS idx_vessel_inspections_status ON vessel_inspections(status);
CREATE INDEX IF NOT EXISTS idx_vessel_inspections_result ON vessel_inspections(final_result);
CREATE INDEX IF NOT EXISTS idx_vessel_inspections_inspector ON vessel_inspections(inspector_id);
CREATE INDEX IF NOT EXISTS idx_vessel_inspection_items_inspection ON vessel_inspection_items(inspection_id);
CREATE INDEX IF NOT EXISTS idx_vessel_inspection_items_status ON vessel_inspection_items(status);

ALTER TABLE vessel_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE vessel_inspection_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vessel_inspections_select" ON vessel_inspections;
CREATE POLICY "vessel_inspections_select" ON vessel_inspections FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessel_inspections_insert" ON vessel_inspections;
CREATE POLICY "vessel_inspections_insert" ON vessel_inspections FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessel_inspections_update" ON vessel_inspections;
CREATE POLICY "vessel_inspections_update" ON vessel_inspections FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessel_inspections_delete" ON vessel_inspections;
CREATE POLICY "vessel_inspections_delete" ON vessel_inspections FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessel_inspection_items_select" ON vessel_inspection_items;
CREATE POLICY "vessel_inspection_items_select" ON vessel_inspection_items FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessel_inspection_items_insert" ON vessel_inspection_items;
CREATE POLICY "vessel_inspection_items_insert" ON vessel_inspection_items FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessel_inspection_items_update" ON vessel_inspection_items;
CREATE POLICY "vessel_inspection_items_update" ON vessel_inspection_items FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessel_inspection_items_delete" ON vessel_inspection_items;
CREATE POLICY "vessel_inspection_items_delete" ON vessel_inspection_items FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

DROP TRIGGER IF EXISTS audit_public_vessel_inspections ON vessel_inspections;
CREATE TRIGGER audit_public_vessel_inspections
  AFTER INSERT OR UPDATE OR DELETE ON vessel_inspections
  FOR EACH ROW EXECUTE FUNCTION audit_row_change();

CREATE OR REPLACE FUNCTION finalize_vessel_inspection(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_insp vessel_inspections%ROWTYPE;
  v_missing int;
  v_nok_without_obs int;
BEGIN
  IF get_user_role() <> 'gestor' THEN
    RAISE EXCEPTION 'Sem permissão para finalizar inspeção.';
  END IF;

  SELECT * INTO v_insp FROM vessel_inspections WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inspeção não encontrada.';
  END IF;
  IF v_insp.status = 'finalizada' THEN
    RAISE EXCEPTION 'Esta inspeção já foi finalizada.';
  END IF;
  IF v_insp.vessel_id IS NULL THEN
    RAISE EXCEPTION 'Selecione a embarcação.';
  END IF;
  IF v_insp.inspection_date IS NULL THEN
    RAISE EXCEPTION 'Informe a data da inspeção.';
  END IF;
  IF v_insp.inspection_time IS NULL THEN
    RAISE EXCEPTION 'Informe o horário da inspeção.';
  END IF;
  IF v_insp.location IS NULL OR btrim(v_insp.location) = '' THEN
    RAISE EXCEPTION 'Informe o local da inspeção.';
  END IF;
  IF v_insp.inspector_name IS NULL OR btrim(v_insp.inspector_name) = '' THEN
    RAISE EXCEPTION 'Informe o responsável pela inspeção.';
  END IF;
  IF v_insp.final_result IS NULL THEN
    RAISE EXCEPTION 'Informe o resultado final da inspeção.';
  END IF;

  SELECT count(*) INTO v_missing
  FROM vessel_inspection_items
  WHERE inspection_id = p_id AND status IS NULL;

  IF v_missing > 0 THEN
    RAISE EXCEPTION 'Todos os itens do checklist precisam de um status antes de finalizar.';
  END IF;

  SELECT count(*) INTO v_nok_without_obs
  FROM vessel_inspection_items
  WHERE inspection_id = p_id
    AND status = 'nok'
    AND (observation IS NULL OR btrim(observation) = '');

  IF v_nok_without_obs > 0 THEN
    RAISE EXCEPTION 'Itens NOK exigem uma observação descrevendo o problema.';
  END IF;

  UPDATE vessel_inspections
  SET status = 'finalizada',
      finalized_at = now(),
      updated_at = now()
  WHERE id = p_id;

  RETURN jsonb_build_object('ok', true, 'id', p_id);
END;
$$;

GRANT EXECUTE ON FUNCTION finalize_vessel_inspection(uuid) TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'vessel-inspection-attachments',
  'vessel-inspection-attachments',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "vessel_inspection_storage_select" ON storage.objects;
CREATE POLICY "vessel_inspection_storage_select" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'vessel-inspection-attachments' AND get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessel_inspection_storage_insert" ON storage.objects;
CREATE POLICY "vessel_inspection_storage_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'vessel-inspection-attachments' AND get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessel_inspection_storage_update" ON storage.objects;
CREATE POLICY "vessel_inspection_storage_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'vessel-inspection-attachments' AND get_user_role() = 'gestor')
  WITH CHECK (bucket_id = 'vessel-inspection-attachments' AND get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessel_inspection_storage_delete" ON storage.objects;
CREATE POLICY "vessel_inspection_storage_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'vessel-inspection-attachments' AND get_user_role() = 'gestor');
