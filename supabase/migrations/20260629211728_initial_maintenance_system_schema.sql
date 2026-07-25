/*
# Sistema de Gestão de Manutenção - Schema Inicial

## Descrição
Cria o schema completo para o sistema de gestão de manutenção de veículos automotores e embarcações,
com controle de contratos, ordens de serviço, orçamentos e perfis de acesso.

## Tabelas Criadas

### 1. profiles
Perfil do usuário autenticado: gestor, cliente ou credenciado.
- id: referência ao auth.users
- role: enum (gestor | cliente | credenciado)
- full_name, email, phone: dados do usuário
- client_id: para perfil cliente, vincula ao cliente
- credenciado_id: para perfil credenciado, vincula ao credenciado

### 2. clients
Empresas contratantes (clientes).
- CNPJ, razão social, contato, endereço, status.

### 3. contracts
Contratos firmados com clientes. Controle financeiro central.
- Valor contratado, empenhado, executado, faturado, pago, saldo.
- Abatimento automático via trigger ao aprovar orçamento.

### 4. credenciados
Oficinas, estaleiros, prestadores de serviço.
- Tipo: oficina_mecanica | empresa_nautica | estaleiro | prestador
- CNPJ, contato, especialidades.

### 5. vehicles
Veículos automotores (frota).
- Placa, RENAVAM, chassi, marca, modelo, ano, KM, status.
- Vinculado a cliente e contrato.

### 6. vessels
Embarcações (frota náutica).
- Nome, inscrição náutica, tipo, fabricante, horímetro, status.
- Vinculado a cliente e contrato.

### 7. service_orders
Ordens de serviço digitais. Documento central.
- Numeração automática, tipo (veiculo|embarcacao), status com 11 estágios.
- Vinculada a cliente, contrato, ativo, credenciado.

### 8. budgets
Orçamentos vinculados a ordens de serviço.
- Peças, serviços, mão de obra, valor total.
- Status: pendente | aprovado | reprovado | ajuste_solicitado.
- Aprovação atualiza automaticamente o saldo do contrato.

### 9. budget_items
Itens de orçamento (peças, serviços, mão de obra).

### 10. preventive_maintenance
Planos de manutenção preventiva por ativo.
- Critério: km | horas | data
- Próxima revisão agendada.

### 11. audit_logs
Log de auditoria de todas as ações relevantes.
- Usuário, perfil, ação, tabela, registro, dados anteriores/novos.

## Segurança
- RLS habilitado em todas as tabelas.
- Gestor: acesso total.
- Cliente: acesso apenas aos dados do próprio contrato/cliente.
- Credenciado: acesso apenas aos dados vinculados ao seu login.
- Políticas separadas por operação (SELECT, INSERT, UPDATE, DELETE).

## Notas Importantes
1. O abatimento do saldo contratual ocorre automaticamente via trigger ao aprovar orçamento.
2. O número da OS é gerado automaticamente via sequence.
3. Todas as alterações relevantes geram log de auditoria.
*/

-- ============================================================
-- ENUMS
-- ============================================================

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('gestor', 'cliente', 'credenciado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE asset_status AS ENUM ('ativo', 'inativo', 'em_manutencao', 'bloqueado', 'vendido');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE contract_status AS ENUM ('ativo', 'encerrado', 'suspenso', 'em_renovacao');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE os_status AS ENUM (
    'aberta', 'em_analise', 'aguardando_diagnostico', 'aguardando_orcamento',
    'aguardando_aprovacao', 'aprovada', 'em_execucao', 'finalizada',
    'faturada', 'paga', 'cancelada', 'reprovada'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE budget_status AS ENUM ('pendente', 'aprovado', 'reprovado', 'ajuste_solicitado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE credenciado_type AS ENUM ('oficina_mecanica', 'empresa_nautica', 'estaleiro', 'prestador');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE maintenance_type AS ENUM ('preventiva', 'corretiva');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE asset_type AS ENUM ('veiculo', 'embarcacao');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================
-- SEQUENCE FOR OS NUMBER
-- ============================================================
CREATE SEQUENCE IF NOT EXISTS os_number_seq START 1000;

-- ============================================================
-- CLIENTS
-- ============================================================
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

-- ============================================================
-- CONTRACTS
-- ============================================================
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

-- Computed: available_balance = total_value - committed_value

-- ============================================================
-- CREDENCIADOS
-- ============================================================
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
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE credenciados ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- PROFILES (extends auth.users)
-- ============================================================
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

-- ============================================================
-- VEHICLES
-- ============================================================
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

-- ============================================================
-- VESSELS
-- ============================================================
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

-- ============================================================
-- SERVICE ORDERS
-- ============================================================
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

-- ============================================================
-- BUDGETS
-- ============================================================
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

-- ============================================================
-- BUDGET ITEMS
-- ============================================================
CREATE TABLE IF NOT EXISTS budget_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id uuid NOT NULL REFERENCES budgets(id) ON DELETE CASCADE,
  item_type text NOT NULL DEFAULT 'peca', -- peca | servico | mao_de_obra
  description text NOT NULL,
  quantity numeric(10,2) NOT NULL DEFAULT 1,
  unit_price numeric(15,2) NOT NULL DEFAULT 0,
  total_price numeric(15,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE budget_items ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- PREVENTIVE MAINTENANCE PLANS
-- ============================================================
CREATE TABLE IF NOT EXISTS preventive_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  asset_type asset_type NOT NULL,
  vehicle_id uuid REFERENCES vehicles(id) ON DELETE CASCADE,
  vessel_id uuid REFERENCES vessels(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  interval_type text NOT NULL DEFAULT 'km', -- km | horas | dias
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

-- ============================================================
-- AUDIT LOGS
-- ============================================================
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

-- ============================================================
-- INDEXES
-- ============================================================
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

-- ============================================================
-- TRIGGER: Auto-update contract committed_value when budget approved
-- ============================================================
CREATE OR REPLACE FUNCTION update_contract_on_budget_approval()
RETURNS TRIGGER AS $$
DECLARE
  v_contract_id uuid;
  v_old_value numeric(15,2);
  v_new_value numeric(15,2);
BEGIN
  -- Only trigger when status changes to 'aprovado'
  IF NEW.status = 'aprovado' AND (OLD.status IS DISTINCT FROM 'aprovado') THEN
    -- Get the contract from the service order
    SELECT contract_id INTO v_contract_id
    FROM service_orders
    WHERE id = NEW.service_order_id;

    -- Add to committed_value
    UPDATE contracts
    SET committed_value = committed_value + NEW.total_value,
        updated_at = now()
    WHERE id = v_contract_id;

    -- Update the OS approved_value and status
    UPDATE service_orders
    SET approved_value = NEW.total_value,
        approved_at = now(),
        status = 'aprovada',
        updated_at = now()
    WHERE id = NEW.service_order_id;

  -- If budget was previously approved and now rejected, reverse the deduction
  ELSIF OLD.status = 'aprovado' AND NEW.status != 'aprovado' THEN
    SELECT contract_id INTO v_contract_id
    FROM service_orders
    WHERE id = NEW.service_order_id;

    UPDATE contracts
    SET committed_value = GREATEST(0, committed_value - OLD.total_value),
        updated_at = now()
    WHERE id = v_contract_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_budget_approval ON budgets;
CREATE TRIGGER trigger_budget_approval
  AFTER UPDATE ON budgets
  FOR EACH ROW
  EXECUTE FUNCTION update_contract_on_budget_approval();

-- ============================================================
-- TRIGGER: Update executed_value when OS is finalized
-- ============================================================
CREATE OR REPLACE FUNCTION update_contract_on_os_finish()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'finalizada' AND OLD.status != 'finalizada' THEN
    UPDATE contracts
    SET executed_value = executed_value + NEW.approved_value,
        committed_value = GREATEST(0, committed_value - NEW.approved_value),
        updated_at = now()
    WHERE id = NEW.contract_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_os_finish ON service_orders;
CREATE TRIGGER trigger_os_finish
  AFTER UPDATE ON service_orders
  FOR EACH ROW
  EXECUTE FUNCTION update_contract_on_os_finish();

-- ============================================================
-- TRIGGER: Auto-create profile on user signup
-- ============================================================
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id, role, full_name, email)
  VALUES (
    NEW.id,
    COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'gestor'),
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

-- ============================================================
-- HELPER FUNCTION: Get current user role
-- ============================================================
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS text AS $$
  SELECT role::text FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- ============================================================
-- HELPER FUNCTION: Get current user client_id
-- ============================================================
CREATE OR REPLACE FUNCTION get_user_client_id()
RETURNS uuid AS $$
  SELECT client_id FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- ============================================================
-- HELPER FUNCTION: Get current user credenciado_id
-- ============================================================
CREATE OR REPLACE FUNCTION get_user_credenciado_id()
RETURNS uuid AS $$
  SELECT credenciado_id FROM profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- ============================================================
-- RLS POLICIES
-- ============================================================

-- PROFILES
DROP POLICY IF EXISTS "profiles_select" ON profiles;
CREATE POLICY "profiles_select" ON profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid() OR get_user_role() = 'gestor'
  );

DROP POLICY IF EXISTS "profiles_insert" ON profiles;
CREATE POLICY "profiles_insert" ON profiles FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_update" ON profiles;
CREATE POLICY "profiles_update" ON profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR get_user_role() = 'gestor')
  WITH CHECK (id = auth.uid() OR get_user_role() = 'gestor');

DROP POLICY IF EXISTS "profiles_delete" ON profiles;
CREATE POLICY "profiles_delete" ON profiles FOR DELETE
  TO authenticated
  USING (get_user_role() = 'gestor');

-- CLIENTS
DROP POLICY IF EXISTS "clients_select" ON clients;
CREATE POLICY "clients_select" ON clients FOR SELECT
  TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR id = get_user_client_id()
  );

DROP POLICY IF EXISTS "clients_insert" ON clients;
CREATE POLICY "clients_insert" ON clients FOR INSERT
  TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "clients_update" ON clients;
CREATE POLICY "clients_update" ON clients FOR UPDATE
  TO authenticated
  USING (get_user_role() = 'gestor')
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "clients_delete" ON clients;
CREATE POLICY "clients_delete" ON clients FOR DELETE
  TO authenticated
  USING (get_user_role() = 'gestor');

-- CONTRACTS
DROP POLICY IF EXISTS "contracts_select" ON contracts;
CREATE POLICY "contracts_select" ON contracts FOR SELECT
  TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
  );

DROP POLICY IF EXISTS "contracts_insert" ON contracts;
CREATE POLICY "contracts_insert" ON contracts FOR INSERT
  TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "contracts_update" ON contracts;
CREATE POLICY "contracts_update" ON contracts FOR UPDATE
  TO authenticated
  USING (get_user_role() = 'gestor')
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "contracts_delete" ON contracts;
CREATE POLICY "contracts_delete" ON contracts FOR DELETE
  TO authenticated
  USING (get_user_role() = 'gestor');

-- CREDENCIADOS
DROP POLICY IF EXISTS "credenciados_select" ON credenciados;
CREATE POLICY "credenciados_select" ON credenciados FOR SELECT
  TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR get_user_role() = 'cliente'
    OR id = get_user_credenciado_id()
  );

DROP POLICY IF EXISTS "credenciados_insert" ON credenciados;
CREATE POLICY "credenciados_insert" ON credenciados FOR INSERT
  TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "credenciados_update" ON credenciados;
CREATE POLICY "credenciados_update" ON credenciados FOR UPDATE
  TO authenticated
  USING (get_user_role() = 'gestor')
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "credenciados_delete" ON credenciados;
CREATE POLICY "credenciados_delete" ON credenciados FOR DELETE
  TO authenticated
  USING (get_user_role() = 'gestor');

-- VEHICLES
DROP POLICY IF EXISTS "vehicles_select" ON vehicles;
CREATE POLICY "vehicles_select" ON vehicles FOR SELECT
  TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
    OR EXISTS (
      SELECT 1 FROM service_orders so
      WHERE so.vehicle_id = vehicles.id
      AND so.credenciado_id = get_user_credenciado_id()
    )
  );

DROP POLICY IF EXISTS "vehicles_insert" ON vehicles;
CREATE POLICY "vehicles_insert" ON vehicles FOR INSERT
  TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vehicles_update" ON vehicles;
CREATE POLICY "vehicles_update" ON vehicles FOR UPDATE
  TO authenticated
  USING (get_user_role() = 'gestor')
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vehicles_delete" ON vehicles;
CREATE POLICY "vehicles_delete" ON vehicles FOR DELETE
  TO authenticated
  USING (get_user_role() = 'gestor');

-- VESSELS
DROP POLICY IF EXISTS "vessels_select" ON vessels;
CREATE POLICY "vessels_select" ON vessels FOR SELECT
  TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
    OR EXISTS (
      SELECT 1 FROM service_orders so
      WHERE so.vessel_id = vessels.id
      AND so.credenciado_id = get_user_credenciado_id()
    )
  );

DROP POLICY IF EXISTS "vessels_insert" ON vessels;
CREATE POLICY "vessels_insert" ON vessels FOR INSERT
  TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessels_update" ON vessels;
CREATE POLICY "vessels_update" ON vessels FOR UPDATE
  TO authenticated
  USING (get_user_role() = 'gestor')
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "vessels_delete" ON vessels;
CREATE POLICY "vessels_delete" ON vessels FOR DELETE
  TO authenticated
  USING (get_user_role() = 'gestor');

-- SERVICE ORDERS
DROP POLICY IF EXISTS "service_orders_select" ON service_orders;
CREATE POLICY "service_orders_select" ON service_orders FOR SELECT
  TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
    OR credenciado_id = get_user_credenciado_id()
  );

DROP POLICY IF EXISTS "service_orders_insert" ON service_orders;
CREATE POLICY "service_orders_insert" ON service_orders FOR INSERT
  TO authenticated
  WITH CHECK (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
  );

DROP POLICY IF EXISTS "service_orders_update" ON service_orders;
CREATE POLICY "service_orders_update" ON service_orders FOR UPDATE
  TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
    OR credenciado_id = get_user_credenciado_id()
  )
  WITH CHECK (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
    OR credenciado_id = get_user_credenciado_id()
  );

DROP POLICY IF EXISTS "service_orders_delete" ON service_orders;
CREATE POLICY "service_orders_delete" ON service_orders FOR DELETE
  TO authenticated
  USING (get_user_role() = 'gestor');

-- BUDGETS
DROP POLICY IF EXISTS "budgets_select" ON budgets;
CREATE POLICY "budgets_select" ON budgets FOR SELECT
  TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR credenciado_id = get_user_credenciado_id()
    OR EXISTS (
      SELECT 1 FROM service_orders so
      WHERE so.id = budgets.service_order_id
      AND so.client_id = get_user_client_id()
    )
  );

DROP POLICY IF EXISTS "budgets_insert" ON budgets;
CREATE POLICY "budgets_insert" ON budgets FOR INSERT
  TO authenticated
  WITH CHECK (
    get_user_role() = 'gestor'
    OR credenciado_id = get_user_credenciado_id()
  );

DROP POLICY IF EXISTS "budgets_update" ON budgets;
CREATE POLICY "budgets_update" ON budgets FOR UPDATE
  TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR credenciado_id = get_user_credenciado_id()
  )
  WITH CHECK (
    get_user_role() = 'gestor'
    OR credenciado_id = get_user_credenciado_id()
  );

DROP POLICY IF EXISTS "budgets_delete" ON budgets;
CREATE POLICY "budgets_delete" ON budgets FOR DELETE
  TO authenticated
  USING (get_user_role() = 'gestor');

-- BUDGET ITEMS
DROP POLICY IF EXISTS "budget_items_select" ON budget_items;
CREATE POLICY "budget_items_select" ON budget_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM budgets b
      WHERE b.id = budget_items.budget_id
      AND (
        get_user_role() = 'gestor'
        OR b.credenciado_id = get_user_credenciado_id()
        OR EXISTS (
          SELECT 1 FROM service_orders so
          WHERE so.id = b.service_order_id
          AND so.client_id = get_user_client_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS "budget_items_insert" ON budget_items;
CREATE POLICY "budget_items_insert" ON budget_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM budgets b
      WHERE b.id = budget_items.budget_id
      AND (get_user_role() = 'gestor' OR b.credenciado_id = get_user_credenciado_id())
    )
  );

DROP POLICY IF EXISTS "budget_items_update" ON budget_items;
CREATE POLICY "budget_items_update" ON budget_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM budgets b
      WHERE b.id = budget_items.budget_id
      AND (get_user_role() = 'gestor' OR b.credenciado_id = get_user_credenciado_id())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM budgets b
      WHERE b.id = budget_items.budget_id
      AND (get_user_role() = 'gestor' OR b.credenciado_id = get_user_credenciado_id())
    )
  );

DROP POLICY IF EXISTS "budget_items_delete" ON budget_items;
CREATE POLICY "budget_items_delete" ON budget_items FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM budgets b
      WHERE b.id = budget_items.budget_id
      AND (get_user_role() = 'gestor' OR b.credenciado_id = get_user_credenciado_id())
    )
  );

-- PREVENTIVE PLANS
DROP POLICY IF EXISTS "preventive_plans_select" ON preventive_plans;
CREATE POLICY "preventive_plans_select" ON preventive_plans FOR SELECT
  TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR client_id = get_user_client_id()
  );

DROP POLICY IF EXISTS "preventive_plans_insert" ON preventive_plans;
CREATE POLICY "preventive_plans_insert" ON preventive_plans FOR INSERT
  TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "preventive_plans_update" ON preventive_plans;
CREATE POLICY "preventive_plans_update" ON preventive_plans FOR UPDATE
  TO authenticated
  USING (get_user_role() = 'gestor')
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "preventive_plans_delete" ON preventive_plans;
CREATE POLICY "preventive_plans_delete" ON preventive_plans FOR DELETE
  TO authenticated
  USING (get_user_role() = 'gestor');

-- AUDIT LOGS
DROP POLICY IF EXISTS "audit_logs_select" ON audit_logs;
CREATE POLICY "audit_logs_select" ON audit_logs FOR SELECT
  TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "audit_logs_insert" ON audit_logs;
CREATE POLICY "audit_logs_insert" ON audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (true);
