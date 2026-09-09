/*
  Prospecção de credenciados — funil antes do cadastro oficial.
  Somente gestor.
*/

DO $$ BEGIN
  CREATE TYPE prospeccao_lead_status AS ENUM (
    'novo', 'contatado', 'em_conversa', 'interessado', 'recusou',
    'pronto_cadastro', 'credenciado', 'invalido'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE prospeccao_channel AS ENUM ('email', 'whatsapp');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE prospeccao_campaign_status AS ENUM (
    'draft', 'running', 'paused', 'completed', 'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE prospeccao_target_status AS ENUM (
    'pending', 'sending', 'sent', 'failed', 'skipped', 'replied'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS prospeccao_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zapi_instance_id text,
  zapi_token text,
  zapi_client_token text,
  email_from text NOT NULL DEFAULT 'Torre Forte <noreply@torreforte.com.br>',
  email_reply_to text,
  ai_prompt text NOT NULL DEFAULT $p$Você é um consultor da Torre Forte, rede que conecta oficinas e prestadores a contratos de manutenção de frota e embarcações.

Regras:
- Tom humano, curto, sem CAPS, sem pressão comercial.
- Explique o que a Torre Forte oferece e por que vale entrar na rede (demandas de clientes contratados, cotação e pagamento organizados).
- Se o lead não tiver interesse, agradeça e encerre.
- Se demonstrar interesse, oriente o cadastro (CNPJ, contato, especialidade) e diga que o gestor avalia a liberação.
- Nunca invente valores, contratos ou prazos.
- Responda em português do Brasil, no máximo 4 parágrafos curtos.
$p$,
  daily_email_limit integer NOT NULL DEFAULT 200,
  daily_whatsapp_limit integer NOT NULL DEFAULT 60,
  delay_min_seconds integer NOT NULL DEFAULT 45,
  delay_max_seconds integer NOT NULL DEFAULT 120,
  lgpd_accepted_at timestamptz,
  lgpd_accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO prospeccao_settings (id)
SELECT gen_random_uuid()
WHERE NOT EXISTS (SELECT 1 FROM prospeccao_settings);

CREATE TABLE IF NOT EXISTS prospeccao_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fantasia text,
  razao_social text,
  cnpj text,
  inscricao_estadual text,
  email text,
  phone text,
  mobile text,
  address text,
  address_number text,
  neighborhood text,
  zip text,
  city text,
  state text,
  country text DEFAULT 'BR',
  source text NOT NULL DEFAULT 'planilha',
  status prospeccao_lead_status NOT NULL DEFAULT 'novo',
  notes text,
  ai_enabled boolean NOT NULL DEFAULT true,
  taken_over_at timestamptz,
  taken_over_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  credenciado_id uuid REFERENCES credenciados(id) ON DELETE SET NULL,
  last_contacted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_prospeccao_leads_cnpj
  ON prospeccao_leads (cnpj) WHERE cnpj IS NOT NULL AND cnpj <> '';
CREATE INDEX IF NOT EXISTS idx_prospeccao_leads_email
  ON prospeccao_leads (email) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_prospeccao_leads_status ON prospeccao_leads (status);
CREATE INDEX IF NOT EXISTS idx_prospeccao_leads_city ON prospeccao_leads (city);
CREATE INDEX IF NOT EXISTS idx_prospeccao_leads_fantasia ON prospeccao_leads (fantasia);

CREATE TABLE IF NOT EXISTS prospeccao_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  channel prospeccao_channel NOT NULL,
  subject text,
  body text NOT NULL,
  variations jsonb NOT NULL DEFAULT '[]'::jsonb,
  status prospeccao_campaign_status NOT NULL DEFAULT 'draft',
  hour_start time NOT NULL DEFAULT '09:00',
  hour_end time NOT NULL DEFAULT '18:00',
  weekdays integer[] NOT NULL DEFAULT '{1,2,3,4,5}',
  daily_limit integer NOT NULL DEFAULT 80,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  started_at timestamptz,
  paused_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS prospeccao_campaign_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES prospeccao_campaigns(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL REFERENCES prospeccao_leads(id) ON DELETE CASCADE,
  status prospeccao_target_status NOT NULL DEFAULT 'pending',
  error_message text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, lead_id)
);

CREATE INDEX IF NOT EXISTS idx_prospeccao_targets_campaign_status
  ON prospeccao_campaign_targets (campaign_id, status);

CREATE TABLE IF NOT EXISTS prospeccao_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES prospeccao_leads(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES prospeccao_campaigns(id) ON DELETE SET NULL,
  channel prospeccao_channel NOT NULL,
  direction text NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  body text NOT NULL,
  generated_by text NOT NULL DEFAULT 'gestor' CHECK (generated_by IN ('ia', 'gestor', 'sistema')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_prospeccao_messages_lead
  ON prospeccao_messages (lead_id, created_at DESC);

ALTER TABLE prospeccao_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE prospeccao_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE prospeccao_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE prospeccao_campaign_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE prospeccao_messages ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON TYPE prospeccao_lead_status TO authenticated, service_role;
GRANT USAGE ON TYPE prospeccao_channel TO authenticated, service_role;
GRANT USAGE ON TYPE prospeccao_campaign_status TO authenticated, service_role;
GRANT USAGE ON TYPE prospeccao_target_status TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON prospeccao_settings TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON prospeccao_leads TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON prospeccao_campaigns TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON prospeccao_campaign_targets TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON prospeccao_messages TO authenticated, service_role;

DROP POLICY IF EXISTS "prospeccao_settings_all" ON prospeccao_settings;
DROP POLICY IF EXISTS "prospeccao_leads_all" ON prospeccao_leads;
DROP POLICY IF EXISTS "prospeccao_campaigns_all" ON prospeccao_campaigns;
DROP POLICY IF EXISTS "prospeccao_targets_all" ON prospeccao_campaign_targets;
DROP POLICY IF EXISTS "prospeccao_messages_all" ON prospeccao_messages;

CREATE POLICY "prospeccao_settings_all" ON prospeccao_settings FOR ALL TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');
CREATE POLICY "prospeccao_leads_all" ON prospeccao_leads FOR ALL TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');
CREATE POLICY "prospeccao_campaigns_all" ON prospeccao_campaigns FOR ALL TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');
CREATE POLICY "prospeccao_targets_all" ON prospeccao_campaign_targets FOR ALL TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');
CREATE POLICY "prospeccao_messages_all" ON prospeccao_messages FOR ALL TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');

CREATE OR REPLACE FUNCTION import_prospeccao_leads(p_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_inserted integer := 0;
  v_skipped integer := 0;
  v_invalid integer := 0;
  rec jsonb;
  v_fantasia text;
  v_cnpj text;
  v_email text;
  v_phone text;
  v_mobile text;
BEGIN
  IF get_user_role() <> 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestor pode importar leads';
  END IF;

  FOR rec IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    v_fantasia := nullif(btrim(coalesce(rec->>'fantasia', '')), '');
    v_cnpj := nullif(regexp_replace(coalesce(rec->>'cnpj', ''), '\D', '', 'g'), '');
    v_email := lower(nullif(btrim(coalesce(rec->>'email', '')), ''));
    IF v_email IN ('n/a', 'na', '-', 'null', 'undefined') THEN
      v_email := NULL;
    END IF;
    v_phone := nullif(regexp_replace(coalesce(rec->>'phone', ''), '\D', '', 'g'), '');
    v_mobile := nullif(regexp_replace(coalesce(rec->>'mobile', ''), '\D', '', 'g'), '');

    IF v_fantasia IS NULL AND v_cnpj IS NULL AND v_email IS NULL THEN
      v_invalid := v_invalid + 1;
      CONTINUE;
    END IF;

    IF v_cnpj IS NOT NULL AND (
      EXISTS (SELECT 1 FROM prospeccao_leads WHERE cnpj = v_cnpj)
      OR EXISTS (SELECT 1 FROM credenciados WHERE regexp_replace(coalesce(cnpj, ''), '\D', '', 'g') = v_cnpj)
    ) THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    IF v_cnpj IS NULL AND v_email IS NOT NULL AND EXISTS (
      SELECT 1 FROM prospeccao_leads WHERE email = v_email
    ) THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    INSERT INTO prospeccao_leads (
      fantasia, razao_social, cnpj, inscricao_estadual, email, phone, mobile,
      address, address_number, neighborhood, zip, city, state, country, source
    ) VALUES (
      v_fantasia,
      nullif(btrim(coalesce(rec->>'razao_social', '')), ''),
      v_cnpj,
      nullif(btrim(coalesce(rec->>'inscricao_estadual', '')), ''),
      v_email,
      v_phone,
      v_mobile,
      nullif(btrim(coalesce(rec->>'address', '')), ''),
      nullif(btrim(coalesce(rec->>'address_number', '')), ''),
      nullif(btrim(coalesce(rec->>'neighborhood', '')), ''),
      nullif(regexp_replace(coalesce(rec->>'zip', ''), '\D', '', 'g'), ''),
      nullif(btrim(coalesce(rec->>'city', '')), ''),
      nullif(upper(btrim(coalesce(rec->>'state', ''))), ''),
      coalesce(nullif(btrim(coalesce(rec->>'country', '')), ''), 'BR'),
      coalesce(nullif(btrim(coalesce(rec->>'source', '')), ''), 'planilha')
    );
    v_inserted := v_inserted + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'inserted', v_inserted,
    'skipped', v_skipped,
    'invalid', v_invalid
  );
END;
$$;

GRANT EXECUTE ON FUNCTION import_prospeccao_leads(jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION promote_lead_to_credenciado(
  p_lead_id uuid,
  p_type text DEFAULT 'prestador'
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_lead prospeccao_leads%ROWTYPE;
  v_id uuid;
  v_type credenciado_type;
BEGIN
  IF get_user_role() <> 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestor pode promover leads';
  END IF;

  SELECT * INTO v_lead FROM prospeccao_leads WHERE id = p_lead_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead não encontrado';
  END IF;
  IF v_lead.credenciado_id IS NOT NULL THEN
    RETURN v_lead.credenciado_id;
  END IF;

  BEGIN
    v_type := p_type::credenciado_type;
  EXCEPTION WHEN invalid_text_representation THEN
    v_type := 'prestador';
  END;

  INSERT INTO credenciados (
    razao_social, cnpj, type, email, phone, address, city, state, contact_name, status
  ) VALUES (
    coalesce(nullif(v_lead.razao_social, ''), nullif(v_lead.fantasia, ''), 'Credenciado prospectado'),
    v_lead.cnpj,
    v_type,
    v_lead.email,
    coalesce(v_lead.mobile, v_lead.phone),
    trim(both ' ' from concat_ws(', ',
      nullif(trim(concat_ws(' ', v_lead.address, v_lead.address_number)), ''),
      v_lead.neighborhood,
      v_lead.zip
    )),
    v_lead.city,
    v_lead.state,
    v_lead.fantasia,
    'ativo'
  )
  RETURNING id INTO v_id;

  UPDATE prospeccao_leads
  SET status = 'credenciado',
      credenciado_id = v_id,
      updated_at = now()
  WHERE id = p_lead_id;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION promote_lead_to_credenciado(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION claim_prospeccao_targets(p_campaign_id uuid, p_limit integer DEFAULT 5)
RETURNS SETOF prospeccao_campaign_targets
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND get_user_role() <> 'gestor' THEN
    RAISE EXCEPTION 'Sem permissão';
  END IF;

  RETURN QUERY
  UPDATE prospeccao_campaign_targets t
  SET status = 'sending'
  FROM (
    SELECT t2.id
    FROM prospeccao_campaign_targets t2
    JOIN prospeccao_campaigns c ON c.id = t2.campaign_id
    WHERE t2.campaign_id = p_campaign_id
      AND t2.status = 'pending'
      AND c.status = 'running'
    ORDER BY t2.created_at
    LIMIT GREATEST(1, LEAST(coalesce(p_limit, 5), 20))
    FOR UPDATE OF t2 SKIP LOCKED
  ) picked
  WHERE t.id = picked.id
  RETURNING t.*;
END;
$$;

GRANT EXECUTE ON FUNCTION claim_prospeccao_targets(uuid, integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION trg_prospeccao_lead_ready()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'pronto_cadastro' AND (OLD.status IS DISTINCT FROM 'pronto_cadastro') THEN
    INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
    SELECT p.id, 'info',
      'Lead pronto para cadastro',
      coalesce(NEW.fantasia, NEW.email, 'Lead') || ' concluiu a conversa e aguarda avaliação.',
      'prospeccao',
      jsonb_build_object('lead_id', NEW.id)
    FROM profiles p
    WHERE p.role = 'gestor' AND coalesce(p.active, true);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prospeccao_lead_ready ON prospeccao_leads;
CREATE TRIGGER trg_prospeccao_lead_ready
  AFTER UPDATE OF status ON prospeccao_leads
  FOR EACH ROW EXECUTE FUNCTION trg_prospeccao_lead_ready();
