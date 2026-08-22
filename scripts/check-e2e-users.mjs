// Lista usuários de teste e opcionalmente reseta a senha.
// Uso: node scripts/check-e2e-users.mjs [emailParaResetar]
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

const target = process.argv[2];

const { data, error } = await sb.auth.admin.listUsers({ perPage: 100 });
if (error) {
  console.error('ERRO:', error.message);
  process.exit(1);
}

for (const u of data.users) {
  console.log(u.email, '|', u.id, '|', u.last_sign_in_at ?? 'nunca logou');
}

if (target) {
  const user = data.users.find((u) => u.email?.toLowerCase() === target.toLowerCase());
  if (!user) {
    console.error(`\nUsuário ${target} não encontrado.`);
    process.exit(1);
  }
  const { error: updErr } = await sb.auth.admin.updateUserById(user.id, { password: '123456' });
  console.log(updErr ? `ERRO ao resetar: ${updErr.message}` : `\nSenha de ${target} resetada para 123456.`);
}
