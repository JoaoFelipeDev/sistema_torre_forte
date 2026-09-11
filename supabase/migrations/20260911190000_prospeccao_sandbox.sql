-- Isola leads de teste (sandbox) da base real de prospecção.

ALTER TABLE prospeccao_leads
  ADD COLUMN IF NOT EXISTS is_sandbox boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_prospeccao_leads_sandbox
  ON prospeccao_leads (updated_at DESC)
  WHERE is_sandbox;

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
  IF v_lead.is_sandbox THEN
    RAISE EXCEPTION 'Lead de sandbox não pode ser promovido a credenciado';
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
