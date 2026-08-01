/*
  Torre Forte — Planos preventivos: máquinas/aeronaves + cálculo de próximo vencimento
*/

ALTER TYPE asset_type ADD VALUE IF NOT EXISTS 'maquina';
ALTER TYPE asset_type ADD VALUE IF NOT EXISTS 'aeronave';

ALTER TABLE preventive_plans
  ADD COLUMN IF NOT EXISTS machine_id uuid REFERENCES machines(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS aircraft_id uuid REFERENCES aircraft(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_preventive_plans_machine ON preventive_plans(machine_id);
CREATE INDEX IF NOT EXISTS idx_preventive_plans_aircraft ON preventive_plans(aircraft_id);

COMMENT ON COLUMN preventive_plans.interval_type IS 'km | horas | dias';
