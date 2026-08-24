import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

const envText = fs.readFileSync('.env', 'utf8');
const env = {};
for (const line of envText.split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}

const supabase = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

const TABLES = [
  'clients', 'contracts', 'credenciados', 'profiles',
  'service_orders', 'budgets', 'budget_items',
  'commitment_notes', 'commitment_note_items', 'financial_transactions',
  'vehicles', 'vessels', 'vessel_engines', 'machines', 'aircraft',
  'preventive_plans', 'fuel_supplies',
  'appointments', 'direct_orders', 'direct_order_items', 'receipts',
  'client_attachments', 'contract_attachments', 'service_order_attachments',
  'service_order_invites',
];

const outDir = path.join('backups', `pre-limpeza-${new Date().toISOString().replace(/[:.]/g, '-')}`);
fs.mkdirSync(outDir, { recursive: true });

const summary = {};

for (const table of TABLES) {
  let all = [];
  let from = 0;
  const pageSize = 1000;
  for (;;) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + pageSize - 1);
    if (error) {
      console.error(`Erro ao ler ${table}:`, error.message);
      break;
    }
    all = all.concat(data ?? []);
    if (!data || data.length < pageSize) break;
    from += pageSize;
  }
  fs.writeFileSync(path.join(outDir, `${table}.json`), JSON.stringify(all, null, 2));
  summary[table] = all.length;
  console.log(`${table}: ${all.length} registros`);
}

fs.writeFileSync(path.join(outDir, '_summary.json'), JSON.stringify(summary, null, 2));
console.log('\nBackup salvo em:', outDir);
