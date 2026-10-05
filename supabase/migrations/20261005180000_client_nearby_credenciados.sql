ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS see_nearby_credenciados boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.client_can_see_nearby_credenciados()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM profiles p
    JOIN clients c ON c.id = p.client_id
    WHERE p.id = auth.uid()
      AND c.see_nearby_credenciados = true
  );
$$;

GRANT EXECUTE ON FUNCTION public.client_can_see_nearby_credenciados() TO authenticated;

DROP POLICY IF EXISTS "credenciados_select" ON credenciados;
CREATE POLICY "credenciados_select" ON credenciados FOR SELECT TO authenticated
  USING (
    get_user_role() = 'gestor'
    OR id = get_user_credenciado_id()
    OR (
      get_user_role() = 'cliente'
      AND (
        (
          status = 'ativo'
          AND client_can_see_nearby_credenciados()
        )
        OR EXISTS (
          SELECT 1
          FROM service_orders so
          WHERE so.credenciado_id = credenciados.id
            AND so.client_id = get_user_client_id()
        )
      )
    )
  );
