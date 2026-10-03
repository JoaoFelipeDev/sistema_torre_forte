CREATE OR REPLACE FUNCTION public.prospeccao_lead_cities(p_states text[] DEFAULT '{}'::text[])
RETURNS TABLE(city text, n bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT btrim(l.city) AS city, count(*)::bigint AS n
  FROM prospeccao_leads l
  WHERE l.is_sandbox = false
    AND l.city IS NOT NULL
    AND btrim(l.city) <> ''
    AND (
      p_states IS NULL
      OR cardinality(p_states) = 0
      OR l.state = ANY(p_states)
    )
  GROUP BY 1
  ORDER BY 1;
$$;

GRANT EXECUTE ON FUNCTION public.prospeccao_lead_cities(text[]) TO authenticated, service_role;
