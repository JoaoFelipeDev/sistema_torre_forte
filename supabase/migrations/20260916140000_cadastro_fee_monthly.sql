-- Taxa de manutenção de cadastro: R$ 169,99 1× no mês com serviço faturado.
-- Sem movimento no mês, não cobra e não acumula (não é assinatura).

ALTER TABLE public.credenciados
  ALTER COLUMN cadastro_fee SET DEFAULT 169.99;

COMMENT ON COLUMN public.credenciados.cadastro_fee IS
  'Taxa de manutenção de cadastro (padrão R$ 169,99). Cobra 1× no mês com OS faturada/paga. Sem movimento não cobra e não acumula.';

UPDATE public.credenciados
SET cadastro_fee = 169.99
WHERE cadastro_fee = 0;
