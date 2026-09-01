-- Retenção de impostos federais por credenciado (isenta no Simples Nacional).

ALTER TABLE public.credenciados
  ADD COLUMN IF NOT EXISTS simples_nacional boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tax_withholding_percent numeric(5,2) NOT NULL DEFAULT 6.15
    CHECK (tax_withholding_percent >= 0 AND tax_withholding_percent <= 100);

COMMENT ON COLUMN public.credenciados.simples_nacional IS
  'Optante pelo Simples Nacional — isento de retenção de impostos federais no extrato da oficina';
COMMENT ON COLUMN public.credenciados.tax_withholding_percent IS
  'Percentual de retenção federal (IR/PIS/COFINS/CSLL) sobre o valor aprovado da OS; ignorado se simples_nacional';
