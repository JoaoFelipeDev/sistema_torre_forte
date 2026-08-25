/*
  Agenda — marca compromissos como concluídos
*/

ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

COMMENT ON COLUMN appointments.completed_at IS 'Quando o gestor marcou o compromisso como concluído/resolvido';
