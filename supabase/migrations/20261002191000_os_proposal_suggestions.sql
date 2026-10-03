ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS proposal_suggestions jsonb,
  ADD COLUMN IF NOT EXISTS proposal_suggestions_hash text,
  ADD COLUMN IF NOT EXISTS proposal_suggestions_at timestamptz,
  ADD COLUMN IF NOT EXISTS proposal_suggestions_source text;
