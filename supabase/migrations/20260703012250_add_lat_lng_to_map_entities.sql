ALTER TABLE credenciados ADD COLUMN IF NOT EXISTS latitude double precision;
ALTER TABLE credenciados ADD COLUMN IF NOT EXISTS longitude double precision;
ALTER TABLE fuel_stations ADD COLUMN IF NOT EXISTS latitude double precision;
ALTER TABLE fuel_stations ADD COLUMN IF NOT EXISTS longitude double precision;
