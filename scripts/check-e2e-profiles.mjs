// Mapeia perfis (role, cliente, credenciado) dos usuários.
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(
  readFileSync('.env', 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => {
      const idx = l.indexOf('=');
      return [l.slice(0, idx).trim(), l.slice(idx + 1).trim()];
    }),
);

const sb = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: profiles, error } = await sb
  .from('profiles')
  .select('id, email, role, client_id, credenciado_id, clients(razao_social), credenciados(razao_social)');
if (error) {
  console.error('ERRO:', error.message);
  process.exit(1);
}
for (const p of profiles) {
  console.log(
    p.email, '|', p.role,
    '| cliente:', p.clients?.razao_social ?? '-',
    '| credenciado:', p.credenciados?.razao_social ?? '-',
  );
}
