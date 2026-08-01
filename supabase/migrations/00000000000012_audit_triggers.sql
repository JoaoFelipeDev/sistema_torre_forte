/*
  Torre Forte — Auditoria automática via triggers
  Registra INSERT/UPDATE/DELETE em entidades críticas na tabela audit_logs.
*/

-- Função genérica de auditoria (SECURITY DEFINER para gravar independente de RLS do caller)
CREATE OR REPLACE FUNCTION audit_row_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_role text;
  v_old jsonb;
  v_new jsonb;
  v_record_id text;
BEGIN
  v_user_id := auth.uid();
  BEGIN
    v_role := get_user_role();
  EXCEPTION WHEN OTHERS THEN
    v_role := NULL;
  END;

  IF TG_OP = 'INSERT' THEN
    v_new := to_jsonb(NEW);
    v_record_id := v_new->>'id';
    INSERT INTO audit_logs (user_id, user_role, action, table_name, record_id, old_data, new_data)
    VALUES (v_user_id, v_role, 'INSERT', TG_TABLE_NAME, v_record_id, NULL, v_new);
    RETURN NEW;

  ELSIF TG_OP = 'UPDATE' THEN
    v_old := to_jsonb(OLD);
    v_new := to_jsonb(NEW);
    v_record_id := v_new->>'id';

    -- Ignora updates que só alteram updated_at (ruído)
    IF (v_old - 'updated_at') IS NOT DISTINCT FROM (v_new - 'updated_at') THEN
      RETURN NEW;
    END IF;

    INSERT INTO audit_logs (user_id, user_role, action, table_name, record_id, old_data, new_data)
    VALUES (v_user_id, v_role, 'UPDATE', TG_TABLE_NAME, v_record_id, v_old, v_new);
    RETURN NEW;

  ELSIF TG_OP = 'DELETE' THEN
    v_old := to_jsonb(OLD);
    v_record_id := v_old->>'id';
    INSERT INTO audit_logs (user_id, user_role, action, table_name, record_id, old_data, new_data)
    VALUES (v_user_id, v_role, 'DELETE', TG_TABLE_NAME, v_record_id, v_old, NULL);
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

-- Apenas INSERT no ledger (imutável por design)
CREATE OR REPLACE FUNCTION audit_row_insert_only()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_role text;
  v_new jsonb;
BEGIN
  v_user_id := auth.uid();
  BEGIN
    v_role := get_user_role();
  EXCEPTION WHEN OTHERS THEN
    v_role := NULL;
  END;

  v_new := to_jsonb(NEW);
  INSERT INTO audit_logs (user_id, user_role, action, table_name, record_id, old_data, new_data)
  VALUES (v_user_id, v_role, 'INSERT', TG_TABLE_NAME, v_new->>'id', NULL, v_new);
  RETURN NEW;
END;
$$;

-- Contratos e financeiro
DROP TRIGGER IF EXISTS audit_public_contracts ON contracts;
CREATE TRIGGER audit_public_contracts
  AFTER INSERT OR UPDATE OR DELETE ON contracts
  FOR EACH ROW EXECUTE FUNCTION audit_row_change();

DROP TRIGGER IF EXISTS audit_public_financial_transactions ON financial_transactions;
CREATE TRIGGER audit_public_financial_transactions
  AFTER INSERT ON financial_transactions
  FOR EACH ROW EXECUTE FUNCTION audit_row_insert_only();

DROP TRIGGER IF EXISTS audit_public_commitment_notes ON commitment_notes;
CREATE TRIGGER audit_public_commitment_notes
  AFTER INSERT OR UPDATE OR DELETE ON commitment_notes
  FOR EACH ROW EXECUTE FUNCTION audit_row_change();

-- Operacional
DROP TRIGGER IF EXISTS audit_public_service_orders ON service_orders;
CREATE TRIGGER audit_public_service_orders
  AFTER INSERT OR UPDATE OR DELETE ON service_orders
  FOR EACH ROW EXECUTE FUNCTION audit_row_change();

DROP TRIGGER IF EXISTS audit_public_budgets ON budgets;
CREATE TRIGGER audit_public_budgets
  AFTER INSERT OR UPDATE OR DELETE ON budgets
  FOR EACH ROW EXECUTE FUNCTION audit_row_change();

-- Cadastros sensíveis
DROP TRIGGER IF EXISTS audit_public_clients ON clients;
CREATE TRIGGER audit_public_clients
  AFTER INSERT OR UPDATE OR DELETE ON clients
  FOR EACH ROW EXECUTE FUNCTION audit_row_change();

DROP TRIGGER IF EXISTS audit_public_profiles ON profiles;
CREATE TRIGGER audit_public_profiles
  AFTER INSERT OR UPDATE OR DELETE ON profiles
  FOR EACH ROW EXECUTE FUNCTION audit_row_change();

DROP TRIGGER IF EXISTS audit_public_credenciados ON credenciados;
CREATE TRIGGER audit_public_credenciados
  AFTER INSERT OR UPDATE OR DELETE ON credenciados
  FOR EACH ROW EXECUTE FUNCTION audit_row_change();

COMMENT ON FUNCTION audit_row_change() IS 'Trigger genérico: grava INSERT/UPDATE/DELETE em audit_logs';
COMMENT ON FUNCTION audit_row_insert_only() IS 'Trigger para tabelas append-only (ex.: financial_transactions)';
