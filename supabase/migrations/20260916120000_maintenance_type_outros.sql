-- Chamados que não são manutenção corretiva/preventiva (material, fornecimento, etc.).
ALTER TYPE public.maintenance_type ADD VALUE IF NOT EXISTS 'outros';
