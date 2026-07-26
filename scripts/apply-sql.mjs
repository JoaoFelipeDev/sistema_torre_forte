/**
 * Aplica um arquivo SQL no Postgres do Supabase.
 * Uso: SUPABASE_DB_URL="postgresql://..." node scripts/apply-sql.mjs supabase/migrations/00000000000004_notifications.sql
 */
import { readFileSync } from 'fs';
import pg from 'pg';

const dbUrl = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;
const file = process.argv[2];

if (!dbUrl) {
  console.error('Defina SUPABASE_DB_URL ou DATABASE_URL (Connection string do Supabase → Settings → Database).');
  process.exit(1);
}
if (!file) {
  console.error('Informe o caminho do arquivo .sql');
  process.exit(1);
}

const sql = readFileSync(file, 'utf8');
const client = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });

try {
  await client.connect();
  await client.query(sql);
  console.log(`Migration aplicada: ${file}`);
} catch (err) {
  console.error('Erro ao aplicar migration:', err.message);
  process.exit(1);
} finally {
  await client.end();
}
