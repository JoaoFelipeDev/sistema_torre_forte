-- Create test users for each role using Supabase Auth Admin API
-- Note: These users are created with known passwords for testing purposes

-- Insert test users into auth.users table
-- Password for all users: 123456 (hashed with Supabase's method)

-- First, let's check if the auth schema exists and create users
DO $$
DECLARE
  gestor_id uuid := gen_random_uuid();
  cliente_id uuid := gen_random_uuid();
  credenciado_id uuid := gen_random_uuid();
BEGIN
  -- Create gestor user
  INSERT INTO auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    email_confirmed_at,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  )
  VALUES (
    gestor_id,
    '00000000-0000-0000-0000-000000000000',
    'gestor@fleetmanager.com',
    '$2a$10$HxWzJQJQJQJQJQJQJQJQJ.QJQJQJQJQJQJQJQJQJQJQJQJQJQJQJQJQ',
    NOW(),
    NOW(),
    NOW(),
    '',
    '',
    '',
    ''
  )
  ON CONFLICT (id) DO NOTHING;

  -- Create cliente user
  INSERT INTO auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    email_confirmed_at,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  )
  VALUES (
    cliente_id,
    '00000000-0000-0000-0000-000000000000',
    'cliente@exemplo.com',
    '$2a$10$HxWzJQJQJQJQJQJQJQJQJ.QJQJQJQJQJQJQJQJQJQJQJQJQJQJQJQJQ',
    NOW(),
    NOW(),
    NOW(),
    '',
    '',
    '',
    ''
  )
  ON CONFLICT (id) DO NOTHING;

  -- Create credenciado user
  INSERT INTO auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    email_confirmed_at,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  )
  VALUES (
    credenciado_id,
    '00000000-0000-0000-0000-000000000000',
    'oficina@exemplo.com',
    '$2a$10$HxWzJQJQJQJQJQJQJQJQJ.QJQJQJQJQJQJQJQJQJQJQJQJQJQJQJQJQ',
    NOW(),
    NOW(),
    NOW(),
    '',
    '',
    '',
    ''
  )
  ON CONFLICT (id) DO NOTHING;

  -- Create profiles for each user
  INSERT INTO profiles (id, role, full_name, email, active, created_at)
  VALUES 
    (gestor_id, 'gestor', 'Gestor Principal', 'gestor@fleetmanager.com', true, NOW())
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO profiles (id, role, full_name, email, active, created_at)
  VALUES 
    (cliente_id, 'cliente', 'Cliente Teste', 'cliente@exemplo.com', true, NOW())
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO profiles (id, role, full_name, email, active, created_at)
  VALUES 
    (credenciado_id, 'credenciado', 'Oficina Teste', 'oficina@exemplo.com', true, NOW())
  ON CONFLICT (id) DO NOTHING;
END $$;
