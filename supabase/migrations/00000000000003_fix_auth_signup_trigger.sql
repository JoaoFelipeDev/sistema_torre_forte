/*
  Corrige "Database error saving new user" no signup.
  Causas comuns: search_path, cast de enum inválido, RLS/permissões do supabase_auth_admin.
  Execute no SQL Editor do Supabase se o cadastro falhar.
*/

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role user_role := 'gestor';
  v_full_name text;
  v_meta_role text;
BEGIN
  v_meta_role := NULLIF(TRIM(NEW.raw_user_meta_data->>'role'), '');

  IF v_meta_role IN ('gestor', 'cliente', 'credenciado') THEN
    v_role := v_meta_role::user_role;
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

-- Permissões exigidas pelo Supabase Auth ao executar o trigger
GRANT USAGE ON SCHEMA public TO supabase_auth_admin;

GRANT INSERT, UPDATE ON public.profiles TO supabase_auth_admin;

GRANT EXECUTE ON FUNCTION public.handle_new_user() TO supabase_auth_admin;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
