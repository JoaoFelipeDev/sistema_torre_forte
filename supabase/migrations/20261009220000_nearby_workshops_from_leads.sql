ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS nearby_radius_km integer NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS nearby_cities text[] NOT NULL DEFAULT '{}';

ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS indicated_workshop jsonb;

CREATE OR REPLACE FUNCTION public.norm_city(t text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT lower(btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')));
$$;

CREATE OR REPLACE FUNCTION public.geo_distance_km(
  lat1 double precision,
  lng1 double precision,
  lat2 double precision,
  lng2 double precision
)
RETURNS double precision
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN lat1 IS NULL OR lng1 IS NULL OR lat2 IS NULL OR lng2 IS NULL THEN NULL
    ELSE 6371 * 2 * asin(sqrt(
      power(sin(radians(lat2 - lat1) / 2), 2)
      + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
    ))
  END;
$$;

CREATE OR REPLACE FUNCTION public.nearby_workshops_for_client(
  p_lat double precision DEFAULT NULL,
  p_lng double precision DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  name text,
  city text,
  state text,
  phone text,
  address text,
  latitude double precision,
  longitude double precision,
  kind text,
  already_partner boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_client clients%ROWTYPE;
  v_cities text[];
  v_radius integer;
BEGIN
  IF get_user_role() IS DISTINCT FROM 'cliente' THEN
    RETURN;
  END IF;
  IF NOT client_can_see_nearby_credenciados() THEN
    RETURN;
  END IF;

  SELECT * INTO v_client FROM clients WHERE id = get_user_client_id();
  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_radius := COALESCE(NULLIF(v_client.nearby_radius_km, 0), 30);
  v_cities := COALESCE(v_client.nearby_cities, '{}');
  IF cardinality(v_cities) = 0 AND COALESCE(btrim(v_client.city), '') <> '' THEN
    v_cities := ARRAY[v_client.city];
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.razao_social,
    c.city,
    c.state,
    c.phone,
    c.address,
    c.latitude,
    c.longitude,
    'rede'::text,
    true
  FROM credenciados c
  WHERE c.status = 'ativo'
    AND (
      (
        cardinality(v_cities) > 0
        AND public.norm_city(c.city) IN (SELECT public.norm_city(x) FROM unnest(v_cities) AS x)
      )
      OR (
        p_lat IS NOT NULL AND p_lng IS NOT NULL
        AND c.latitude IS NOT NULL AND c.longitude IS NOT NULL
        AND public.geo_distance_km(p_lat, p_lng, c.latitude, c.longitude) <= v_radius
      )
    )

  UNION ALL

  SELECT
    l.id,
    COALESCE(NULLIF(btrim(l.fantasia), ''), NULLIF(btrim(l.razao_social), ''), 'Oficina'),
    l.city,
    l.state,
    COALESCE(NULLIF(btrim(l.mobile), ''), NULLIF(btrim(l.phone), '')),
    NULLIF(btrim(concat_ws(', ', l.address, l.address_number, l.neighborhood)), ''),
    NULL::double precision,
    NULL::double precision,
    'planilha'::text,
    false
  FROM prospeccao_leads l
  WHERE COALESCE(l.is_sandbox, false) = false
    AND l.status IS DISTINCT FROM 'invalido'
    AND l.credenciado_id IS NULL
    AND l.status IS DISTINCT FROM 'credenciado'
    AND COALESCE(NULLIF(btrim(l.mobile), ''), NULLIF(btrim(l.phone), '')) IS NOT NULL
    AND cardinality(v_cities) > 0
    AND public.norm_city(l.city) IN (SELECT public.norm_city(x) FROM unnest(v_cities) AS x)

  LIMIT 80;
END;
$$;

GRANT EXECUTE ON FUNCTION public.norm_city(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.geo_distance_km(double precision, double precision, double precision, double precision) TO authenticated;
GRANT EXECUTE ON FUNCTION public.nearby_workshops_for_client(double precision, double precision) TO authenticated;
