/*
  Meu Negócio — Agenda com lembretes (gestor)
*/

CREATE TABLE IF NOT EXISTS appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  all_day boolean NOT NULL DEFAULT false,
  location text,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  direct_order_id uuid REFERENCES direct_orders(id) ON DELETE SET NULL,
  service_order_id uuid REFERENCES service_orders(id) ON DELETE SET NULL,
  remind_minutes_before integer NOT NULL DEFAULT 60,
  reminded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_appointments_starts ON appointments(starts_at);
CREATE INDEX IF NOT EXISTS idx_appointments_reminded ON appointments(reminded_at) WHERE reminded_at IS NULL;

DROP POLICY IF EXISTS "appointments_select" ON appointments;
CREATE POLICY "appointments_select" ON appointments FOR SELECT TO authenticated
  USING (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "appointments_insert" ON appointments;
CREATE POLICY "appointments_insert" ON appointments FOR INSERT TO authenticated
  WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "appointments_update" ON appointments;
CREATE POLICY "appointments_update" ON appointments FOR UPDATE TO authenticated
  USING (get_user_role() = 'gestor') WITH CHECK (get_user_role() = 'gestor');

DROP POLICY IF EXISTS "appointments_delete" ON appointments;
CREATE POLICY "appointments_delete" ON appointments FOR DELETE TO authenticated
  USING (get_user_role() = 'gestor');

CREATE OR REPLACE FUNCTION generate_appointment_reminders()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_appt record;
  v_count integer := 0;
  v_starts timestamptz;
  v_msg text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN 0;
  END IF;

  IF get_user_role() <> 'gestor' THEN
    RETURN 0;
  END IF;

  FOR v_appt IN
    SELECT *
    FROM appointments
    WHERE reminded_at IS NULL
      AND starts_at > now()
      AND starts_at - (remind_minutes_before || ' minutes')::interval <= now()
  LOOP
    v_starts := v_appt.starts_at;
    v_msg := 'Compromisso em '
      || to_char(v_starts AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI');
    IF v_appt.location IS NOT NULL AND v_appt.location <> '' THEN
      v_msg := v_msg || ' — ' || v_appt.location;
    END IF;

    PERFORM notify_users_by_role(
      'gestor'::user_role,
      'compromisso_lembrete',
      v_appt.title,
      v_msg,
      'agenda',
      jsonb_build_object('appointment_id', v_appt.id)
    );

    UPDATE appointments SET reminded_at = now(), updated_at = now() WHERE id = v_appt.id;
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION generate_appointment_reminders() TO authenticated;
