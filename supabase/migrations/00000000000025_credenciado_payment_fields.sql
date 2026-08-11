/*
  Dados bancários / pagamento do credenciado para documento formal da OS (formato Marinha).
*/

ALTER TABLE credenciados
  ADD COLUMN IF NOT EXISTS payment_methods text,
  ADD COLUMN IF NOT EXISTS pix_key text,
  ADD COLUMN IF NOT EXISTS bank_name text,
  ADD COLUMN IF NOT EXISTS bank_agency text,
  ADD COLUMN IF NOT EXISTS bank_account text,
  ADD COLUMN IF NOT EXISTS bank_account_type text;

COMMENT ON COLUMN credenciados.payment_methods IS 'Meios de pagamento exibidos na OS formal (ex.: Boleto, PIX, transferência)';
COMMENT ON COLUMN credenciados.pix_key IS 'Chave PIX para documento formal';
COMMENT ON COLUMN credenciados.bank_name IS 'Banco — documento formal OS';
COMMENT ON COLUMN credenciados.bank_agency IS 'Agência — documento formal OS';
COMMENT ON COLUMN credenciados.bank_account IS 'Conta — documento formal OS';
COMMENT ON COLUMN credenciados.bank_account_type IS 'Tipo de conta (Corrente/Poupança)';
