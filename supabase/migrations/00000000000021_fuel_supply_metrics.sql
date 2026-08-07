/*
  Torre Forte — Métricas de abastecimento (modelo L/h, R$/h, autonomia)
  - odometer_start: hodômetro/horímetro inicial do período
  - tank_capacity_liters: capacidade opcional informada no lançamento
  - operating_cost_rate: custo por km (veículo) ou por hora (embarcação)
*/

ALTER TABLE fuel_supplies
  ADD COLUMN IF NOT EXISTS odometer_start numeric(12,2),
  ADD COLUMN IF NOT EXISTS tank_capacity_liters numeric(10,2),
  ADD COLUMN IF NOT EXISTS operating_cost_rate numeric(12,4);

COMMENT ON COLUMN fuel_supplies.odometer_start IS 'Hodômetro/horímetro no início do período (leitura final fica em odometer_reading)';
COMMENT ON COLUMN fuel_supplies.tank_capacity_liters IS 'Capacidade do tanque (L) opcional — usada para autonomia';
COMMENT ON COLUMN fuel_supplies.operating_cost_rate IS 'Custo operacional: R$/km (veículo) ou R$/h (embarcação)';
