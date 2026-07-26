/*
  Torre Forte — Seed de usuários de teste (opcional)
  Recomendado: use a Edge Function seed-users com service role key.
  Ou crie usuários manualmente pelo painel Supabase → Authentication.
*/

-- Documentação de usuários de teste esperados:
-- gestor@fleetmanager.com     / senha definida na edge function
-- cliente@exemplo.com         / senha definida na edge function
-- oficina@exemplo.com         / senha definida na edge function

-- Após criar usuários via Auth, vincule perfis a entidades:
-- UPDATE profiles SET client_id = '<uuid-do-cliente>' WHERE email = 'cliente@exemplo.com';
-- UPDATE profiles SET credenciado_id = '<uuid-do-credenciado>' WHERE email = 'oficina@exemplo.com';

SELECT 'Seed documentado. Crie usuários via Supabase Auth ou edge function seed-users.' AS info;
