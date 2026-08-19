-- Descontos por item definidos no cadastro do credenciado (fixos na cotação).

ALTER TABLE public.credenciados
  ADD COLUMN IF NOT EXISTS parts_discount_percent numeric(5,2) NOT NULL DEFAULT 0
    CHECK (parts_discount_percent >= 0 AND parts_discount_percent <= 100),
  ADD COLUMN IF NOT EXISTS services_discount_percent numeric(5,2) NOT NULL DEFAULT 0
    CHECK (services_discount_percent >= 0 AND services_discount_percent <= 100);

COMMENT ON COLUMN public.credenciados.parts_discount_percent IS 'Desconto % aplicado automaticamente em itens do tipo peça na cotação';
COMMENT ON COLUMN public.credenciados.services_discount_percent IS 'Desconto % aplicado automaticamente em serviços e mão de obra na cotação';
