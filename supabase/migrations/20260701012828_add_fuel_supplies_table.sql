/*
# Tabela de Abastecimentos (fuel_supplies)

## Descrição
Cria a tabela para registro de abastecimentos de combustível de veículos e embarcações.

## Nova Tabela: fuel_supplies
- id: chave primária
- client_id: referência ao cliente
- contract_id: referência ao contrato (opcional)
- asset_type: 'veiculo' | 'embarcacao'
- vehicle_id: referência ao veículo (opcional)
- vessel_id: referência à embarcação (opcional)
- equipment_name: nome do equipamento (desnormalizado para relatório)
- cost_center: centro de custo
- fuel_type: tipo de combustível
- driver_name: nome do motorista/operador
- odometer_reading: leitura do odômetro/horímetro
- distance_traveled: distância percorrida (km)
- liters: litros abastecidos
- price_per_liter: preço por litro
- total_cost: custo total
- fuel_station: posto de combustível
- payment_method: forma de pagamento
- fuel_consumption: consumo (km/l ou l/h)
- full_tank: tanque cheio (boolean)
- supply_date: data/hora do abastecimento
- notes: observações

## Segurança
- RLS habilitado
- Gestor: acesso total
- Cliente: acesso apenas aos próprios registros
*/

CREATE TABLE IF NOT EXISTS fuel_supplies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  contract_id uuid REFERENCES contracts(id) ON DELETE SET NULL,
  asset_type asset_type NOT NULL DEFAULT 'veiculo',
  vehicle_id uuid REFERENCES vehicles(id) ON DELETE SET NULL,
  vessel_id uuid REFERENCES vessels(id) ON DELETE SET NULL,
  equipment_name text,
  cost_center text,
  fuel_type text NOT NULL DEFAULT 'diesel',
  driver_name text,
  odometer_reading numeric(12,2),
  distance_traveled numeric(10,2),
  liters numeric(10,3) NOT NULL DEFAULT 0,
  price_per_liter numeric(10,4) NOT NULL DEFAULT 0,
  total_cost numeric(15,2) GENERATED ALWAYS AS (liters * price_per_liter) STORED,
  fuel_station text,
  payment_method text DEFAULT 'À Vista',
  fuel_consumption numeric(10,3),
  full_tank boolean DEFAULT false,
  supply_date timestamptz NOT NULL DEFAULT now(),
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE fuel_supplies ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_fuel_supplies_client_id ON fuel_supplies(client_id);
CREATE INDEX IF NOT EXISTS idx_fuel_supplies_vehicle_id ON fuel_supplies(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_fuel_supplies_vessel_id ON fuel_supplies(vessel_id);
CREATE INDEX IF NOT EXISTS idx_fuel_supplies_supply_date ON fuel_supplies(supply_date DESC);
CREATE INDEX IF NOT EXISTS idx_fuel_supplies_asset_type ON fuel_supplies(asset_type);

DROP POLICY IF EXISTS "fuel_supplies_select" ON fuel_supplies;
CREATE POLICY "fuel_supplies_select" ON fuel_supplies FOR SELECT
  TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
  );

DROP POLICY IF EXISTS "fuel_supplies_insert" ON fuel_supplies;
CREATE POLICY "fuel_supplies_insert" ON fuel_supplies FOR INSERT
  TO authenticated
  WITH CHECK (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
  );

DROP POLICY IF EXISTS "fuel_supplies_update" ON fuel_supplies;
CREATE POLICY "fuel_supplies_update" ON fuel_supplies FOR UPDATE
  TO authenticated
  USING (get_user_role() = 'gestor')
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "fuel_supplies_delete" ON fuel_supplies;
CREATE POLICY "fuel_supplies_delete" ON fuel_supplies FOR DELETE
  TO authenticated
  USING (get_user_role() = 'gestor');
