/*
  Torre Forte — Novas categorias de documentos do credenciado
  Demanda da reunião 21/08/2026: CNH do responsável e certidões (trabalhista/ISS/ICMS).
*/

ALTER TYPE credenciado_doc_category ADD VALUE IF NOT EXISTS 'cnh';
ALTER TYPE credenciado_doc_category ADD VALUE IF NOT EXISTS 'certidao_trabalhista';
ALTER TYPE credenciado_doc_category ADD VALUE IF NOT EXISTS 'certidao_iss';
ALTER TYPE credenciado_doc_category ADD VALUE IF NOT EXISTS 'certidao_icms';
