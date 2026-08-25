/*
  Remove o cliente MARITIMA ANGRA 1 COMERCIAL LTDA e o contrato CTR 003 - MARITIMA ANGRA,
  e tudo que estiver relacionado (OS, orçamentos, notas de empenho, frota, abastecimentos,
  agenda, pedidos avulsos, anexos e login de cliente vinculado).

  Mantém SOMENTE:
    - Cliente: Centro de Avaliação da Ilha da Marambaia (CADIM)
    - Contrato: CADIM - 01

  Backup completo dos dados foi feito antes desta migração (scripts/backup-before-cleanup.mjs).
*/

DO $$
DECLARE
  v_keep_clients_count integer;
  v_keep_contracts_count integer;
  v_rows integer;
BEGIN
  CREATE TEMP TABLE _keep_clients ON COMMIT DROP AS
    SELECT id FROM clients
    WHERE razao_social = 'Centro de Avaliação da Ilha da Marambaia (CADIM)';

  CREATE TEMP TABLE _keep_contracts ON COMMIT DROP AS
    SELECT id FROM contracts
    WHERE contract_number = 'CADIM - 01';

  SELECT count(*) INTO v_keep_clients_count FROM _keep_clients;
  SELECT count(*) INTO v_keep_contracts_count FROM _keep_contracts;

  IF v_keep_clients_count <> 1 THEN
    RAISE EXCEPTION 'Sanity check falhou: esperado 1 cliente a manter, encontrado %', v_keep_clients_count;
  END IF;
  IF v_keep_contracts_count <> 1 THEN
    RAISE EXCEPTION 'Sanity check falhou: esperado 1 contrato a manter, encontrado %', v_keep_contracts_count;
  END IF;

  CREATE TEMP TABLE _del_clients ON COMMIT DROP AS
    SELECT id FROM clients WHERE id NOT IN (SELECT id FROM _keep_clients);

  CREATE TEMP TABLE _del_contracts ON COMMIT DROP AS
    SELECT id FROM contracts WHERE id NOT IN (SELECT id FROM _keep_contracts);

  CREATE TEMP TABLE _del_service_orders ON COMMIT DROP AS
    SELECT id FROM service_orders
    WHERE client_id IN (SELECT id FROM _del_clients)
       OR contract_id IN (SELECT id FROM _del_contracts);

  DELETE FROM financial_transactions WHERE contract_id IN (SELECT id FROM _del_contracts);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'financial_transactions removidas: %', v_rows;

  DELETE FROM budgets WHERE service_order_id IN (SELECT id FROM _del_service_orders);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'budgets removidos: %', v_rows;

  DELETE FROM service_orders WHERE id IN (SELECT id FROM _del_service_orders);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'service_orders removidas: %', v_rows;

  DELETE FROM commitment_notes WHERE contract_id IN (SELECT id FROM _del_contracts);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'commitment_notes removidas: %', v_rows;

  DELETE FROM preventive_plans WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'preventive_plans removidos: %', v_rows;

  DELETE FROM fuel_supplies WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'fuel_supplies removidos: %', v_rows;

  DELETE FROM appointments WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'appointments removidos: %', v_rows;

  DELETE FROM direct_orders WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'direct_orders removidos: %', v_rows;

  DELETE FROM vehicles WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'vehicles removidos: %', v_rows;

  DELETE FROM vessels WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'vessels removidos: %', v_rows;

  DELETE FROM machines WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'machines removidos: %', v_rows;

  DELETE FROM aircraft WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'aircraft removidos: %', v_rows;

  DELETE FROM auth.users WHERE id IN (
    SELECT id FROM profiles WHERE client_id IN (SELECT id FROM _del_clients)
  );
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'logins de clientes removidos: %', v_rows;

  DELETE FROM contracts WHERE id IN (SELECT id FROM _del_contracts);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'contracts removidos: %', v_rows;

  DELETE FROM clients WHERE id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'clients removidos: %', v_rows;

  PERFORM recalculate_contract_financials(NULL);
END $$;
