/*
  Torre Forte — Motores por embarcação (propulsão detalhada)
*/

CREATE TABLE IF NOT EXISTS vessel_engines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vessel_id uuid NOT NULL REFERENCES vessels(id) ON DELETE CASCADE,
  name text NOT NULL,
  manufacturer text,
  model text,
  power_hp numeric(8,2),
  serial_number text,
  fuel_type text,
  contract_hour_meter numeric(10,1) NOT NULL DEFAULT 0,
  hour_meter numeric(10,1) NOT NULL DEFAULT 0,
  notes text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vessel_engines_vessel_id ON vessel_engines(vessel_id);

ALTER TABLE vessel_engines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vessel_engines_select" ON vessel_engines;
CREATE POLICY "vessel_engines_select" ON vessel_engines FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM vessels v
      WHERE v.id = vessel_engines.vessel_id
        AND (
          get_user_role() = 'gestor'
          OR v.client_id = get_user_client_id()
          OR EXISTS (
            SELECT 1 FROM service_orders so
            WHERE so.vessel_id = v.id AND so.credenciado_id = get_user_credenciado_id()
          )
        )
    )
  );

DROP POLICY IF EXISTS "vessel_engines_insert" ON vessel_engines;
CREATE POLICY "vessel_engines_insert" ON vessel_engines FOR INSERT TO authenticated
  WITH CHECK (
    get_user_role() = 'gestor'
    AND EXISTS (SELECT 1 FROM vessels v WHERE v.id = vessel_engines.vessel_id)
  );

DROP POLICY IF EXISTS "vessel_engines_update" ON vessel_engines;
CREATE POLICY "vessel_engines_update" ON vessel_engines FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor')
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessel_engines_delete" ON vessel_engines;
CREATE POLICY "vessel_engines_delete" ON vessel_engines FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

-- Migra cadastros legados (um motor por embarcação)
INSERT INTO vessel_engines (
  vessel_id, name, power_hp, contract_hour_meter, hour_meter, sort_order
)
SELECT
  v.id,
  COALESCE(NULLIF(TRIM(v.motorization), ''), 'Motor principal'),
  v.engine_power_hp,
  COALESCE(v.contract_hour_meter, v.hour_meter, 0),
  COALESCE(v.hour_meter, 0),
  0
FROM vessels v
WHERE NOT EXISTS (SELECT 1 FROM vessel_engines ve WHERE ve.vessel_id = v.id)
  AND (
    NULLIF(TRIM(COALESCE(v.motorization, '')), '') IS NOT NULL
    OR v.engine_count IS NOT NULL
    OR v.engine_power_hp IS NOT NULL
    OR COALESCE(v.contract_hour_meter, v.hour_meter, 0) > 0
  );
