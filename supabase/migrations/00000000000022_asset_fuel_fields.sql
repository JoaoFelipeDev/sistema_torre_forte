-- Capacidade do tanque (veículo/embarcação) e horímetro baseline do contrato (embarcação)

ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS tank_capacity_liters numeric(10, 2);

ALTER TABLE vessels
  ADD COLUMN IF NOT EXISTS tank_capacity_liters numeric(10, 2),
  ADD COLUMN IF NOT EXISTS contract_hour_meter numeric(12, 2);

-- Baseline = horímetro existente no cadastro
UPDATE vessels
SET contract_hour_meter = hour_meter
WHERE contract_hour_meter IS NULL;

-- Suporte a decimais (horímetro/hodômetro operacional)
ALTER TABLE vessels
  ALTER COLUMN hour_meter TYPE numeric(12, 2) USING hour_meter::numeric;

ALTER TABLE vehicles
  ALTER COLUMN current_km TYPE numeric(12, 2) USING current_km::numeric;

COMMENT ON COLUMN vehicles.tank_capacity_liters IS 'Capacidade do tanque de combustível em litros';
COMMENT ON COLUMN vessels.tank_capacity_liters IS 'Capacidade do tanque de combustível em litros';
COMMENT ON COLUMN vessels.contract_hour_meter IS 'Horímetro no início do contrato (baseline)';
COMMENT ON COLUMN vessels.hour_meter IS 'Horímetro operacional atual (atualizado por abastecimento/preventiva)';
