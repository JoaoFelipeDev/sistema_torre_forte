/*
  Torre Forte — Novas categorias de documentos do cliente (cadastro)
  Certidões trabalhista, procuradoria, positiva, ISS, ICMS, alvará e CNH.
*/

ALTER TYPE client_doc_category ADD VALUE IF NOT EXISTS 'certidao_trabalhista';
ALTER TYPE client_doc_category ADD VALUE IF NOT EXISTS 'certidao_procuradoria';
ALTER TYPE client_doc_category ADD VALUE IF NOT EXISTS 'certidao_positiva';
ALTER TYPE client_doc_category ADD VALUE IF NOT EXISTS 'certidao_iss';
ALTER TYPE client_doc_category ADD VALUE IF NOT EXISTS 'certidao_icms';
ALTER TYPE client_doc_category ADD VALUE IF NOT EXISTS 'alvara';
ALTER TYPE client_doc_category ADD VALUE IF NOT EXISTS 'cnh';
