/*
  Torre Forte — Schema baseline consolidado
  Execute este arquivo em um projeto Supabase novo (SQL Editor).
  Inclui: enums, tabelas, índices, RLS, helpers e trigger de perfil.
*/

-- ENUMS
DO $$ BEGIN CREATE TYPE user_role AS ENUM ('gestor', 'cliente', 'credenciado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE asset_status AS ENUM ('ativo', 'inativo', 'em_manutencao', 'bloqueado', 'vendido');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE contract_status AS ENUM ('ativo', 'encerrado', 'suspenso', 'em_renovacao');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE os_status AS ENUM (
  'aberta', 'em_analise', 'aguardando_diagnostico', 'aguardando_orcamento',
  'aguardando_aprovacao', 'aprovada', 'em_execucao', 'finalizada',
  'faturada', 'paga', 'cancelada', 'reprovada'
);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE budget_status AS ENUM ('pendente', 'aprovado', 'reprovado', 'ajuste_solicitado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE credenciado_type AS ENUM ('oficina_mecanica', 'empresa_nautica', 'estaleiro', 'prestador');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE maintenance_type AS ENUM ('preventiva', 'corretiva');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE asset_type AS ENUM ('veiculo', 'embarcacao');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE SEQUENCE IF NOT EXISTS os_number_seq START 1000;

-- CLIENTS
CREATE TABLE IF NOT EXISTS clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  razao_social text NOT NULL,
  cnpj text UNIQUE,
  email text,
  phone text,
  address text,
  city text,
  state text,
  contact_name text,
  status text NOT NULL DEFAULT 'ativo',
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;

-- CONTRACTS
CREATE TABLE IF NOT EXISTS contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_number text NOT NULL UNIQUE,
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  start_date date NOT NULL,
  end_date date NOT NULL,
  total_value numeric(15,2) NOT NULL DEFAULT 0,
  committed_value numeric(15,2) NOT NULL DEFAULT 0,
  executed_value numeric(15,2) NOT NULL DEFAULT 0,
  invoiced_value numeric(15,2) NOT NULL DEFAULT 0,
  paid_value numeric(15,2) NOT NULL DEFAULT 0,
  cost_center text,
  status contract_status NOT NULL DEFAULT 'ativo',
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;

-- CREDENCIADOS
CREATE TABLE IF NOT EXISTS credenciados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  razao_social text NOT NULL,
  cnpj text UNIQUE,
  type credenciado_type NOT NULL DEFAULT 'oficina_mecanica',
  email text,
  phone text,
  address text,
  city text,
  state text,
  contact_name text,
  specialties text,
  status text NOT NULL DEFAULT 'ativo',
  notes text,
  latitude double precision,
  longitude double precision,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE credenciados ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role user_role NOT NULL DEFAULT 'gestor',
  full_name text NOT NULL,
  email text NOT NULL,
  phone text,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  credenciado_id uuid REFERENCES credenciados(id) ON DELETE SET NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- VEHICLES
CREATE TABLE IF NOT EXISTS vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  contract_id uuid REFERENCES contracts(id) ON DELETE SET NULL,
  plate text NOT NULL,
  renavam text,
  chassis text,
  brand text NOT NULL,
  model text NOT NULL,
  year integer,
  fuel_type text,
  current_km integer DEFAULT 0,
  vehicle_type text DEFAULT 'automovel',
  cost_center text,
  responsible_unit text,
  responsible_person text,
  status asset_status NOT NULL DEFAULT 'ativo',
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;

-- VESSELS
CREATE TABLE IF NOT EXISTS vessels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  contract_id uuid REFERENCES contracts(id) ON DELETE SET NULL,
  name text NOT NULL,
  registration_number text,
  vessel_type text NOT NULL,
  manufacturer text,
  model text,
  year integer,
  motorization text,
  hour_meter integer DEFAULT 0,
  capacity text,
  operation_location text,
  responsible_person text,
  status asset_status NOT NULL DEFAULT 'ativo',
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE vessels ENABLE ROW LEVEL SECURITY;

-- SERVICE ORDERS
CREATE TABLE IF NOT EXISTS service_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  os_number text NOT NULL UNIQUE DEFAULT 'OS-' || nextval('os_number_seq'),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  contract_id uuid NOT NULL REFERENCES contracts(id) ON DELETE RESTRICT,
  asset_type asset_type NOT NULL,
  vehicle_id uuid REFERENCES vehicles(id) ON DELETE SET NULL,
  vessel_id uuid REFERENCES vessels(id) ON DELETE SET NULL,
  credenciado_id uuid REFERENCES credenciados(id) ON DELETE SET NULL,
  maintenance_type maintenance_type NOT NULL DEFAULT 'corretiva',
  title text NOT NULL,
  description text,
  diagnosis text,
  approved_value numeric(15,2) DEFAULT 0,
  status os_status NOT NULL DEFAULT 'aberta',
  priority text DEFAULT 'normal',
  opened_at timestamptz DEFAULT now(),
  approved_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  invoiced_at timestamptz,
  paid_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE service_orders ENABLE ROW LEVEL SECURITY;

-- BUDGETS
CREATE TABLE IF NOT EXISTS budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE RESTRICT,
  credenciado_id uuid NOT NULL REFERENCES credenciados(id) ON DELETE RESTRICT,
  total_parts numeric(15,2) DEFAULT 0,
  total_services numeric(15,2) DEFAULT 0,
  total_labor numeric(15,2) DEFAULT 0,
  total_value numeric(15,2) GENERATED ALWAYS AS (total_parts + total_services + total_labor) STORED,
  status budget_status NOT NULL DEFAULT 'pendente',
  rejection_reason text,
  adjustment_notes text,
  submitted_at timestamptz DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE budgets ENABLE ROW LEVEL SECURITY;

-- BUDGET ITEMS
CREATE TABLE IF NOT EXISTS budget_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id uuid NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
  item_type text NOT NULL DEFAULT 'peca',
  description text NOT NULL,
  quantity numeric(10,2) NOT NULL DEFAULT 1,
  unit_price numeric(15,2) NOT NULL DEFAULT 0,
  total_price numeric(15,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE budget_items ENABLE ROW LEVEL SECURITY;

-- PREVENTIVE PLANS
CREATE TABLE IF NOT EXISTS preventive_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  asset_type asset_type NOT NULL,
  vehicle_id uuid REFERENCES vehicles(id) ON DELETE CASCADE,
  vessel_id uuid REFERENCES vessels(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  interval_type text NOT NULL DEFAULT 'km',
  interval_value integer NOT NULL DEFAULT 5000,
  last_done_value integer,
  last_done_date date,
  next_due_value integer,
  next_due_date date,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE preventive_plans ENABLE ROW LEVEL SECURITY;

-- AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  user_role text,
  action text NOT NULL,
  table_name text NOT NULL,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  ip_address text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- FUEL STATIONS
CREATE TABLE IF NOT EXISTS fuel_stations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  cnpj text,
  supplier_type text NOT NULL DEFAULT 'posto',
  fuel_types text[] DEFAULT '{}',
  address text,
  city text,
  state text,
  phone text,
  contact_name text,
  email text,
  status text NOT NULL DEFAULT 'ativo',
  notes text,
  latitude double precision,
  longitude double precision,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE fuel_stations ENABLE ROW LEVEL SECURITY;

-- FUEL SUPPLIES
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

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_contracts_client_id ON contracts(client_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_client_id ON vehicles(client_id);
CREATE INDEX IF NOT EXISTS idx_vessels_client_id ON vessels(client_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_client_id ON service_orders(client_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_contract_id ON service_orders(contract_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_credenciado_id ON service_orders(credenciado_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_status ON service_orders(status);
CREATE INDEX IF NOT EXISTS idx_budgets_service_order_id ON budgets(service_order_id);
CREATE INDEX IF NOT EXISTS idx_budgets_credenciado_id ON budgets(credenciado_id);
CREATE INDEX IF NOT EXISTS idx_budgets_status ON budgets(status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_client_id ON profiles(client_id);
CREATE INDEX IF NOT EXISTS idx_profiles_credenciado_id ON profiles(credenciado_id);
CREATE INDEX IF NOT EXISTS idx_fuel_supplies_client_id ON fuel_supplies(client_id);
CREATE INDEX IF NOT EXISTS idx_fuel_supplies_supply_date ON fuel_supplies(supply_date DESC);

-- HELPERS
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS text AS $$
  SELECT role::text FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION get_user_client_id()
RETURNS uuid AS $$
  SELECT client_id FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION get_user_credenciado_id()
RETURNS uuid AS $$
  SELECT credenciado_id FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- AUTO-CREATE PROFILE ON SIGNUP
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role user_role := 'gestor';
  v_full_name text;
  v_meta_role text;
BEGIN
  v_meta_role := NULLIF(TRIM(NEW.raw_user_meta_data->>'role'), '');

  IF v_meta_role IN ('gestor', 'cliente', 'credenciado') THEN
    v_role := v_meta_role::user_role;
  END IF;

  v_full_name := NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), '');
  IF v_full_name IS NULL THEN
    v_full_name := COALESCE(NEW.email, 'Usuário');
  END IF;

  INSERT INTO public.profiles (id, role, full_name, email)
  VALUES (NEW.id, v_role, v_full_name, NEW.email)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
GRANT INSERT, UPDATE ON public.profiles TO supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO supabase_auth_admin;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- RLS POLICIES (abbreviated — full set)
DROP POLICY IF EXISTS "profiles_select" ON profiles;
CREATE POLICY "profiles_select" ON profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR get_user_role() = 'gestor');
DROP POLICY IF EXISTS "profiles_insert" ON profiles;
CREATE POLICY "profiles_insert" ON profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
DROP POLICY IF EXISTS "profiles_update" ON profiles;
CREATE POLICY "profiles_update" ON profiles FOR UPDATE TO authenticated
  USING (id = auth.uid() OR get_user_role() = 'gestor') WITH CHECK (id = auth.uid() OR get_user_role() = 'gestor');
DROP POLICY IF EXISTS "profiles_delete" ON profiles;
CREATE POLICY "profiles_delete" ON profiles FOR DELETE TO authenticated USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "clients_select" ON clients;
CREATE POLICY "clients_select" ON clients FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor' OR id = get_user_client_id());
DROP POLICY IF EXISTS "clients_insert" ON clients;
CREATE POLICY "clients_insert" ON clients FOR INSERT TO authenticated WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "clients_update" ON clients;
CREATE POLICY "clients_update" ON clients FOR UPDATE TO authenticated USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "clients_delete" ON clients;
CREATE POLICY "clients_delete" ON clients FOR DELETE TO authenticated USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "contracts_select" ON contracts;
CREATE POLICY "contracts_select" ON contracts FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor' OR client_id = get_user_client_id());
DROP POLICY IF EXISTS "contracts_insert" ON contracts;
CREATE POLICY "contracts_insert" ON contracts FOR INSERT TO authenticated WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "contracts_update" ON contracts;
CREATE POLICY "contracts_update" ON contracts FOR UPDATE TO authenticated USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "contracts_delete" ON contracts;
CREATE POLICY "contracts_delete" ON contracts FOR DELETE TO authenticated USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "credenciados_select" ON credenciados;
CREATE POLICY "credenciados_select" ON credenciados FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor' OR get_user_role() = 'cliente' OR id = get_user_credenciado_id());
DROP POLICY IF EXISTS "credenciados_insert" ON credenciados;
CREATE POLICY "credenciados_insert" ON credenciados FOR INSERT TO authenticated WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "credenciados_update" ON credenciados;
CREATE POLICY "credenciados_update" ON credenciados FOR UPDATE TO authenticated USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "credenciados_delete" ON credenciados;
CREATE POLICY "credenciados_delete" ON credenciados FOR DELETE TO authenticated USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vehicles_select" ON vehicles;
CREATE POLICY "vehicles_select" ON vehicles FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor' OR client_id = get_user_client_id()
    OR EXISTS (SELECT 1 FROM service_orders so WHERE so.vehicle_id = vehicles.id AND so.credenciado_id = get_user_credenciado_id()));
DROP POLICY IF EXISTS "vehicles_insert" ON vehicles;
CREATE POLICY "vehicles_insert" ON vehicles FOR INSERT TO authenticated WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "vehicles_update" ON vehicles;
CREATE POLICY "vehicles_update" ON vehicles FOR UPDATE TO authenticated USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "vehicles_delete" ON vehicles;
CREATE POLICY "vehicles_delete" ON vehicles FOR DELETE TO authenticated USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessels_select" ON vessels;
CREATE POLICY "vessels_select" ON vessels FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor' OR client_id = get_user_client_id()
    OR EXISTS (SELECT 1 FROM service_orders so WHERE so.vessel_id = vessels.id AND so.credenciado_id = get_user_credenciado_id()));
DROP POLICY IF EXISTS "vessels_insert" ON vessels;
CREATE POLICY "vessels_insert" ON vessels FOR INSERT TO authenticated WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "vessels_update" ON vessels;
CREATE POLICY "vessels_update" ON vessels FOR UPDATE TO authenticated USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "vessels_delete" ON vessels;
CREATE POLICY "vessels_delete" ON vessels FOR DELETE TO authenticated USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "service_orders_select" ON service_orders;
CREATE POLICY "service_orders_select" ON service_orders FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor' OR client_id = get_user_client_id() OR credenciado_id = get_user_credenciado_id());
DROP POLICY IF EXISTS "service_orders_insert" ON service_orders;
CREATE POLICY "service_orders_insert" ON service_orders FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor' OR client_id = get_user_client_id());
DROP POLICY IF EXISTS "service_orders_update" ON service_orders;
CREATE POLICY "service_orders_update" ON service_orders FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor' OR client_id = get_user_client_id() OR credenciado_id = get_user_credenciado_id())
  WITH CHECK (get_user_role() = 'gestor' OR client_id = get_user_client_id() OR credenciado_id = get_user_credenciado_id());
DROP POLICY IF EXISTS "service_orders_delete" ON service_orders;
CREATE POLICY "service_orders_delete" ON service_orders FOR DELETE TO authenticated USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "budgets_select" ON budgets;
CREATE POLICY "budgets_select" ON budgets FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor' OR credenciado_id = get_user_credenciado_id()
    OR EXISTS (SELECT 1 FROM service_orders so WHERE so.id = budgets.service_order_id AND so.client_id = get_user_client_id()));
DROP POLICY IF EXISTS "budgets_insert" ON budgets;
CREATE POLICY "budgets_insert" ON budgets FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor' OR credenciado_id = get_user_credenciado_id());
DROP POLICY IF EXISTS "budgets_update" ON budgets;
CREATE POLICY "budgets_update" ON budgets FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor' OR credenciado_id = get_user_credenciado_id())
  WITH CHECK (get_user_role() = 'gestor' OR credenciado_id = get_user_credenciado_id());
DROP POLICY IF EXISTS "budgets_delete" ON budgets;
CREATE POLICY "budgets_delete" ON budgets FOR DELETE TO authenticated USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "budget_items_select" ON budget_items;
CREATE POLICY "budget_items_select" ON budget_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM budgets b WHERE b.id = budget_items.budget_id AND (
    get_user_role() = 'gestor' OR b.credenciado_id = get_user_credenciado_id()
    OR EXISTS (SELECT 1 FROM service_orders so WHERE so.id = b.service_order_id AND so.client_id = get_user_client_id()))));
DROP POLICY IF EXISTS "budget_items_insert" ON budget_items;
CREATE POLICY "budget_items_insert" ON budget_items FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM budgets b WHERE b.id = budget_items.budget_id AND (get_user_role() = 'gestor' OR b.credenciado_id = get_user_credenciado_id())));
DROP POLICY IF EXISTS "budget_items_update" ON budget_items;
CREATE POLICY "budget_items_update" ON budget_items FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM budgets b WHERE b.id = budget_items.budget_id AND (get_user_role() = 'gestor' OR b.credenciado_id = get_user_credenciado_id())))
  WITH CHECK (EXISTS (SELECT 1 FROM budgets b WHERE b.id = budget_items.budget_id AND (get_user_role() = 'gestor' OR b.credenciado_id = get_user_credenciado_id())));
DROP POLICY IF EXISTS "budget_items_delete" ON budget_items;
CREATE POLICY "budget_items_delete" ON budget_items FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM budgets b WHERE b.id = budget_items.budget_id AND (get_user_role() = 'gestor' OR b.credenciado_id = get_user_credenciado_id())));

DROP POLICY IF EXISTS "preventive_plans_select" ON preventive_plans;
CREATE POLICY "preventive_plans_select" ON preventive_plans FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor' OR client_id = get_user_client_id());
DROP POLICY IF EXISTS "preventive_plans_insert" ON preventive_plans;
CREATE POLICY "preventive_plans_insert" ON preventive_plans FOR INSERT TO authenticated WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "preventive_plans_update" ON preventive_plans;
CREATE POLICY "preventive_plans_update" ON preventive_plans FOR UPDATE TO authenticated USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "preventive_plans_delete" ON preventive_plans;
CREATE POLICY "preventive_plans_delete" ON preventive_plans FOR DELETE TO authenticated USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "audit_logs_select" ON audit_logs;
CREATE POLICY "audit_logs_select" ON audit_logs FOR SELECT TO authenticated USING (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "audit_logs_insert" ON audit_logs;
CREATE POLICY "audit_logs_insert" ON audit_logs FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "fuel_stations_select" ON fuel_stations;
CREATE POLICY "fuel_stations_select" ON fuel_stations FOR SELECT TO authenticated USING (get_user_role() IN ('gestor', 'cliente'));
DROP POLICY IF EXISTS "fuel_stations_insert" ON fuel_stations;
CREATE POLICY "fuel_stations_insert" ON fuel_stations FOR INSERT TO authenticated WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "fuel_stations_update" ON fuel_stations;
CREATE POLICY "fuel_stations_update" ON fuel_stations FOR UPDATE TO authenticated USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "fuel_stations_delete" ON fuel_stations;
CREATE POLICY "fuel_stations_delete" ON fuel_stations FOR DELETE TO authenticated USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "fuel_supplies_select" ON fuel_supplies;
CREATE POLICY "fuel_supplies_select" ON fuel_supplies FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor' OR client_id = get_user_client_id());
DROP POLICY IF EXISTS "fuel_supplies_insert" ON fuel_supplies;
CREATE POLICY "fuel_supplies_insert" ON fuel_supplies FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor' OR client_id = get_user_client_id());
DROP POLICY IF EXISTS "fuel_supplies_update" ON fuel_supplies;
CREATE POLICY "fuel_supplies_update" ON fuel_supplies FOR UPDATE TO authenticated USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');
DROP POLICY IF EXISTS "fuel_supplies_delete" ON fuel_supplies;
CREATE POLICY "fuel_supplies_delete" ON fuel_supplies FOR DELETE TO authenticated USING (get_user_role() = 'gestor');
