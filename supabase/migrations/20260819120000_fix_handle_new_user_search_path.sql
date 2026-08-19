/*
  Corrige "Database error creating new user" na criação de usuários.

  Causa raiz: a migration 20260629211728_initial_maintenance_system_schema.sql
  é aplicada DEPOIS de 00000000000003_fix_auth_signup_trigger.sql (ordenação por
  nome de arquivo) e recriava handle_new_user SEM `SET search_path = public`.
  O GoTrue (role supabase_auth_admin) executa com search_path que não inclui
  `public`, então `INSERT INTO profiles` e o cast `::user_role` falhavam.

  Esta migration reafirma a versão correta, com search_path fixo e objetos
  totalmente qualificados.
*/

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role := 'gestor';
  v_full_name text;
  v_meta_role text;
BEGIN
  v_meta_role := NULLIF(TRIM(NEW.raw_user_meta_data->>'role'), '');

  IF v_meta_role IN ('gestor', 'cliente', 'credenciado') THEN
    v_role := v_meta_role::public.user_role;
  END IF;

  v_full_name := NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), '');
  IF v_full_name IS NULL THEN
    v_full_name := COALESCE(NEW.email, 'Usuário');
  END IF;

  INSERT INTO public.profiles (id, role, full_name, email)
  VALUES (NEW.id, v_role, v_full_name, NEW.email)
  ON CONFLICT (id) DO UPDATE SET
    role = EXCLUDED.role,
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    updated_at = now();

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE LOG 'handle_new_user failed for %: %', NEW.id, SQLERRM;
    RAISE;
END;
$$;

GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
GRANT INSERT, UPDATE ON public.profiles TO supabase_auth_admin;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO supabase_auth_admin;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
