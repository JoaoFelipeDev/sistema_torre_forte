ALTER TABLE prospeccao_campaigns
  ADD COLUMN IF NOT EXISTS audience_filter jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_prospeccao_leads_state ON prospeccao_leads (state);

UPDATE prospeccao_leads
SET state = upper(btrim(state))
WHERE state IS NOT NULL AND state <> upper(btrim(state));
