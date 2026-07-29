/*
  Torre Forte — Campos técnicos de embarcações (ANEXO III)
*/

ALTER TABLE vessels
  ADD COLUMN IF NOT EXISTS employment_type text,
  ADD COLUMN IF NOT EXISTS operation_area text,
  ADD COLUMN IF NOT EXISTS length_total_m numeric(6,2),
  ADD COLUMN IF NOT EXISTS beam_m numeric(6,2),
  ADD COLUMN IF NOT EXISTS depth_m numeric(6,2),
  ADD COLUMN IF NOT EXISTS draft_m numeric(6,2),
  ADD COLUMN IF NOT EXISTS endurance text,
  ADD COLUMN IF NOT EXISTS range_text text,
  ADD COLUMN IF NOT EXISTS max_speed_knots numeric(6,2),
  ADD COLUMN IF NOT EXISTS hull_material text,
  ADD COLUMN IF NOT EXISTS armament text,
  ADD COLUMN IF NOT EXISTS engine_count integer,
  ADD COLUMN IF NOT EXISTS engine_power_hp numeric(8,2),
  ADD COLUMN IF NOT EXISTS propeller_count integer,
  ADD COLUMN IF NOT EXISTS cargo_type text,
  ADD COLUMN IF NOT EXISTS crew_count integer,
  ADD COLUMN IF NOT EXISTS passenger_capacity integer;
