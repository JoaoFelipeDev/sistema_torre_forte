/*
  Limpeza de dados de demonstração/teste.
  Mantém SOMENTE:
    - Cliente: MARITIMA ANGRA 1 COMERCIAL LTDA
    - Cliente: Centro de Avaliação da Ilha da Marambaia (CADIM)  [necessário pois o contrato CADIM pertence a ele]
    - Contrato: CADIM - 01
    - Contrato: CTR 003 - MARITIMA ANGRA
  Remove todos os demais clientes, contratos, OS, orçamentos, notas de empenho,
  frota (veículos/embarcações/máquinas/aeronaves), abastecimentos, planos preventivos,
  agenda, pedidos avulsos, anexos e logins de clientes vinculados a esses registros.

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
    WHERE razao_social IN (
      'MARITIMA ANGRA 1 COMERCIAL LTDA',
      'Centro de Avaliação da Ilha da Marambaia (CADIM)'
    );

  CREATE TEMP TABLE _keep_contracts ON COMMIT DROP AS
    SELECT id FROM contracts
    WHERE contract_number IN ('CADIM - 01', 'CTR 003 - MARITIMA ANGRA');

  SELECT count(*) INTO v_keep_clients_count FROM _keep_clients;
  SELECT count(*) INTO v_keep_contracts_count FROM _keep_contracts;

  IF v_keep_clients_count <> 2 THEN
    RAISE EXCEPTION 'Sanity check falhou: esperado 2 clientes a manter, encontrado %', v_keep_clients_count;
  END IF;
  IF v_keep_contracts_count <> 2 THEN
    RAISE EXCEPTION 'Sanity check falhou: esperado 2 contratos a manter, encontrado %', v_keep_contracts_count;
  END IF;

  CREATE TEMP TABLE _del_clients ON COMMIT DROP AS
    SELECT id FROM clients WHERE id NOT IN (SELECT id FROM _keep_clients);

  CREATE TEMP TABLE _del_contracts ON COMMIT DROP AS
    SELECT id FROM contracts WHERE id NOT IN (SELECT id FROM _keep_contracts);

  CREATE TEMP TABLE _del_service_orders ON COMMIT DROP AS
    SELECT id FROM service_orders
    WHERE client_id IN (SELECT id FROM _del_clients)
       OR contract_id IN (SELECT id FROM _del_contracts);

  -- Movimentações financeiras dos contratos removidos
  DELETE FROM financial_transactions WHERE contract_id IN (SELECT id FROM _del_contracts);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'financial_transactions removidas: %', v_rows;

  -- Orçamentos (e itens, via cascade) das OS removidas
  DELETE FROM budgets WHERE service_order_id IN (SELECT id FROM _del_service_orders);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'budgets removidos: %', v_rows;

  -- OS removidas (anexos e convites saem via cascade)
  DELETE FROM service_orders WHERE id IN (SELECT id FROM _del_service_orders);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'service_orders removidas: %', v_rows;

  -- Notas de empenho dos contratos removidos (itens via cascade)
  DELETE FROM commitment_notes WHERE contract_id IN (SELECT id FROM _del_contracts);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'commitment_notes removidas: %', v_rows;

  -- Planos preventivos dos clientes removidos
  DELETE FROM preventive_plans WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'preventive_plans removidos: %', v_rows;

  -- Abastecimentos dos clientes removidos
  DELETE FROM fuel_supplies WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'fuel_supplies removidos: %', v_rows;

  -- Agenda vinculada aos clientes removidos
  DELETE FROM appointments WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'appointments removidos: %', v_rows;

  -- Pedidos avulsos (itens e recibos via cascade) dos clientes removidos
  DELETE FROM direct_orders WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'direct_orders removidos: %', v_rows;

  -- Frota dos clientes removidos (motores/planos preventivos vinculados saem via cascade)
  DELETE FROM vehicles WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'vehicles removidos: %', v_rows;

  DELETE FROM vessels WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'vessels removidos: %', v_rows;

  DELETE FROM machines WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'machines removidos: %', v_rows;

  DELETE FROM aircraft WHERE client_id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'aircraft removidos: %', v_rows;

  -- Logins de clientes (perfil sai via cascade de auth.users)
  DELETE FROM auth.users WHERE id IN (
    SELECT id FROM profiles WHERE client_id IN (SELECT id FROM _del_clients)
  );
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'logins de clientes removidos: %', v_rows;

  -- Contratos e clientes removidos (anexos saem via cascade)
  DELETE FROM contracts WHERE id IN (SELECT id FROM _del_contracts);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'contracts removidos: %', v_rows;

  DELETE FROM clients WHERE id IN (SELECT id FROM _del_clients);
  GET DIAGNOSTICS v_rows = ROW_COUNT; RAISE NOTICE 'clients removidos: %', v_rows;

  -- Recalcula contadores financeiros dos contratos remanescentes
  PERFORM recalculate_contract_financials(NULL);
END $$;
