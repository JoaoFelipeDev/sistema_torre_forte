/*
  Torre Forte — Notificações: RPCs SECURITY DEFINER para contornar RLS de profiles
  Permite que cliente/credenciado notifiquem gestores e vice-versa.
*/

CREATE OR REPLACE FUNCTION notify_users_by_role(
  p_role user_role,
  p_type text,
  p_title text,
  p_message text,
  p_link_module text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'
)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado'; END IF;

  INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
  SELECT id, p_type, p_title, p_message, p_link_module, p_metadata
  FROM profiles WHERE role = p_role;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION notify_users_by_client(
  p_client_id uuid,
  p_type text,
  p_title text,
  p_message text,
  p_link_module text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'
)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado'; END IF;

  INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
  SELECT id, p_type, p_title, p_message, p_link_module, p_metadata
  FROM profiles WHERE client_id = p_client_id;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION notify_users_by_credenciado(
  p_credenciado_id uuid,
  p_type text,
  p_title text,
  p_message text,
  p_link_module text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'
)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado'; END IF;

  INSERT INTO notifications (user_id, type, title, message, link_module, metadata)
  SELECT id, p_type, p_title, p_message, p_link_module, p_metadata
  FROM profiles WHERE credenciado_id = p_credenciado_id;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION notify_users_by_role(user_role, text, text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION notify_users_by_client(uuid, text, text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION notify_users_by_credenciado(uuid, text, text, text, text, jsonb) TO authenticated;
