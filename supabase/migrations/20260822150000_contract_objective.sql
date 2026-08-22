/*
  Torre Forte — Alvo/objetivo do contrato (serviço, material, misto)
  Permite classificar contratos para relatórios e listagens.
*/

DO $$ BEGIN
  CREATE TYPE contract_objective AS ENUM (
    'servico',
    'material',
    'misto',
    'outro'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE contracts
  ADD COLUMN IF NOT EXISTS contract_objective contract_objective NOT NULL DEFAULT 'servico',
  ADD COLUMN IF NOT EXISTS objective_description text;

COMMENT ON COLUMN contracts.contract_objective IS 'Categoria do alvo: serviço, fornecimento de material, misto ou outro.';
COMMENT ON COLUMN contracts.objective_description IS 'Detalhamento livre, ex.: manutenção de aeronaves.';
