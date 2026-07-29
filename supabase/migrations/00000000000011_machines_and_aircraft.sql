/*
  Torre Forte — Máquinas/Caminhões e Aeronaves
*/

CREATE TABLE IF NOT EXISTS machines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  contract_id uuid REFERENCES contracts(id) ON DELETE SET NULL,
  name text NOT NULL,
  machine_type text NOT NULL DEFAULT 'caminhao',
  brand text,
  model text,
  year integer,
  plate text,
  chassis text,
  serial_number text,
  fuel_type text,
  engine_power_hp numeric(8,2),
  load_capacity_kg numeric(12,2),
  current_hours numeric(12,2) DEFAULT 0,
  current_km integer DEFAULT 0,
  cost_center text,
  responsible_unit text,
  responsible_person text,
  status asset_status NOT NULL DEFAULT 'ativo',
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS aircraft (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  contract_id uuid REFERENCES contracts(id) ON DELETE SET NULL,
  registration text NOT NULL,
  aircraft_type text NOT NULL DEFAULT 'helicoptero',
  manufacturer text,
  model text,
  year integer,
  serial_number text,
  engine_type text,
  flight_hours numeric(12,2) DEFAULT 0,
  passenger_capacity integer,
  cargo_capacity_kg numeric(12,2),
  max_takeoff_weight_kg numeric(12,2),
  cruise_speed_kt numeric(8,2),
  range_nm numeric(8,2),
  base_location text,
  responsible_person text,
  status asset_status NOT NULL DEFAULT 'ativo',
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_machines_client_id ON machines(client_id);
CREATE INDEX IF NOT EXISTS idx_machines_contract_id ON machines(contract_id);
CREATE INDEX IF NOT EXISTS idx_aircraft_client_id ON aircraft(client_id);
CREATE INDEX IF NOT EXISTS idx_aircraft_contract_id ON aircraft(contract_id);

ALTER TABLE machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE aircraft ENABLE ROW LEVEL SECURITY;

-- RLS machines
DROP POLICY IF EXISTS "machines_select" ON machines;
CREATE POLICY "machines_select" ON machines FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor' OR client_id = get_user_client_id());

DROP POLICY IF EXISTS "machines_insert" ON machines;
CREATE POLICY "machines_insert" ON machines FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "machines_update" ON machines;
CREATE POLICY "machines_update" ON machines FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "machines_delete" ON machines;
CREATE POLICY "machines_delete" ON machines FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

-- RLS aircraft
DROP POLICY IF EXISTS "aircraft_select" ON aircraft;
CREATE POLICY "aircraft_select" ON aircraft FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor' OR client_id = get_user_client_id());

DROP POLICY IF EXISTS "aircraft_insert" ON aircraft;
CREATE POLICY "aircraft_insert" ON aircraft FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "aircraft_update" ON aircraft;
CREATE POLICY "aircraft_update" ON aircraft FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "aircraft_delete" ON aircraft;
CREATE POLICY "aircraft_delete" ON aircraft FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');
