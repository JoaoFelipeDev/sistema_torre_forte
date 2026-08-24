/*
  Detalhes de pagamento de OS ao credenciado + RPC mark_os_paid
*/

ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS payment_notes text,
  ADD COLUMN IF NOT EXISTS paid_by uuid REFERENCES auth.users(id);

CREATE OR REPLACE FUNCTION mark_os_paid(
  p_os_id uuid,
  p_paid_at timestamptz DEFAULT now(),
  p_payment_method text DEFAULT NULL,
  p_payment_reference text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_os service_orders%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado';
  END IF;

  IF get_user_role() <> 'gestor' THEN
    RAISE EXCEPTION 'Apenas gestores podem registrar pagamento de OS';
  END IF;

  SELECT * INTO v_os FROM service_orders WHERE id = p_os_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ordem de serviço não encontrada';
  END IF;

  IF v_os.status <> 'faturada' THEN
    RAISE EXCEPTION 'Somente OS faturadas podem ser marcadas como pagas (status atual: %)', v_os.status;
  END IF;

  UPDATE service_orders
  SET status = 'paga',
      paid_at = COALESCE(p_paid_at, now()),
      payment_method = NULLIF(TRIM(COALESCE(p_payment_method, '')), ''),
      payment_reference = NULLIF(TRIM(COALESCE(p_payment_reference, '')), ''),
      payment_notes = NULLIF(TRIM(COALESCE(p_notes, '')), ''),
      paid_by = auth.uid(),
      updated_at = now()
  WHERE id = p_os_id;

  RETURN jsonb_build_object(
    'success', true,
    'service_order_id', p_os_id,
    'status', 'paga'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION mark_os_paid(uuid, timestamptz, text, text, text) TO authenticated;
