/*
  Clientes — campos adicionais do Cartão CNPJ / Receita Federal
  Todos opcionais; preenchidos automaticamente pela consulta CNPJ.
*/

ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS nome_fantasia text,
  ADD COLUMN IF NOT EXISTS porte text,
  ADD COLUMN IF NOT EXISTS natureza_juridica text,
  ADD COLUMN IF NOT EXISTS cnae_principal text,
  ADD COLUMN IF NOT EXISTS cnaes_secundarios text,
  ADD COLUMN IF NOT EXISTS cep text,
  ADD COLUMN IF NOT EXISTS opening_date date,
  ADD COLUMN IF NOT EXISTS situacao_cadastral text,
  ADD COLUMN IF NOT EXISTS situacao_cadastral_data date,
  ADD COLUMN IF NOT EXISTS situacao_cadastral_motivo text,
  ADD COLUMN IF NOT EXISTS situacao_especial text,
  ADD COLUMN IF NOT EXISTS situacao_especial_data date,
  ADD COLUMN IF NOT EXISTS ente_federativo_responsavel text;

COMMENT ON COLUMN clients.natureza_juridica IS 'Código e descrição da natureza jurídica (Receita Federal)';
COMMENT ON COLUMN clients.cnae_principal IS 'Código e descrição da atividade econômica principal';
COMMENT ON COLUMN clients.cnaes_secundarios IS 'Atividades econômicas secundárias (texto multilinha)';
