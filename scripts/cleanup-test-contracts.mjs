/**
 * Remove contratos e movimentações de teste (demo/E2E).
 * Mantém o contrato real CADIM - 01 e NEs 399/402.
 *
 * Uso: node scripts/cleanup-test-contracts.mjs
 */
import { createClient } from '@supabase/supabase-js';
import { readFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

function loadEnvFile() {
  const envPath = join(ROOT, '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Configure VITE_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env');
  process.exit(1);
}

const sb = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function isTestContractNumber(n) {
  return /^CTR-DEMO-/i.test(n) || n === 'CT-2026-001';
}

function isTestNeNumber(n) {
  return /^(E2E-NE-|PW-NE-)/i.test(n ?? '');
}

function isTestTxNotes(notes) {
  const t = (notes ?? '').toLowerCase();
  return t.includes('e2e') || t.includes('pw-ne') || t.includes('cleanup teste') || t.includes('playwright');
}

async function must(label, result) {
  if (result.error) {
    console.error(`❌ ${label}:`, result.error.message);
    throw result.error;
  }
  return result.data;
}

async function deleteContractCascade(contractId, label) {
  console.log(`\n→ Limpando contrato ${label} (${contractId})`);

  const os = await must(
    'list OS',
    await sb.from('service_orders').select('id').eq('contract_id', contractId),
  );
  const osIds = (os ?? []).map((o) => o.id);

  if (osIds.length) {
    const budgets = await must(
      'list budgets',
      await sb.from('budgets').select('id').in('service_order_id', osIds),
    );
    const budgetIds = (budgets ?? []).map((b) => b.id);
    if (budgetIds.length) {
      await must('delete budget_items', await sb.from('budget_items').delete().in('budget_id', budgetIds));
      // Desvincula txs dos budgets antes de apagar
      await must(
        'null budget on txs',
        await sb.from('financial_transactions').update({ budget_id: null }).in('budget_id', budgetIds),
      );
      await must('delete budgets', await sb.from('budgets').delete().in('id', budgetIds));
    }

    await must(
      'null OS on txs',
      await sb.from('financial_transactions').update({ service_order_id: null }).in('service_order_id', osIds),
    );
  }

  const { count: txCount } = await sb
    .from('financial_transactions')
    .delete({ count: 'exact' })
    .eq('contract_id', contractId);
  console.log(`  movimentações removidas: ${txCount ?? 0}`);

  if (osIds.length) {
    await must('delete OS', await sb.from('service_orders').delete().in('id', osIds));
    console.log(`  OS removidas: ${osIds.length}`);
  }

  // NEs caem em CASCADE, mas apagamos explicitamente por clareza
  const { count: neCount } = await sb
    .from('commitment_notes')
    .delete({ count: 'exact' })
    .eq('contract_id', contractId);
  console.log(`  NEs removidas: ${neCount ?? 0}`);

  await must('delete contract', await sb.from('contracts').delete().eq('id', contractId));
  console.log(`  ✓ contrato ${label} excluído`);
}

async function cleanCadimTestData(cadimId) {
  console.log(`\n→ Limpando movimentações/NEs de teste no CADIM (${cadimId})`);

  const nes = await must(
    'list CADIM NEs',
    await sb.from('commitment_notes').select('id, number').eq('contract_id', cadimId),
  );
  const testNeIds = (nes ?? []).filter((n) => isTestNeNumber(n.number)).map((n) => n.id);
  console.log(`  NEs de teste: ${testNeIds.length}`, (nes ?? []).filter((n) => isTestNeNumber(n.number)).map((n) => n.number));

  const txs = await must(
    'list CADIM txs',
    await sb.from('financial_transactions').select('id, notes, commitment_note_id, transaction_type, amount').eq('contract_id', cadimId),
  );

  const testTxIds = (txs ?? [])
    .filter((t) => {
      if (testNeIds.includes(t.commitment_note_id) || isTestTxNotes(t.notes)) return true;
      // Empenhos órfãos de E2E (R$ 500, sem NE/notes) — leftover após estorno apagado
      if (
        t.transaction_type === 'empenho' &&
        !t.commitment_note_id &&
        !t.notes &&
        Number(t.amount) === 500
      ) {
        return true;
      }
      return false;
    })
    .map((t) => t.id);

  console.log(`  movimentações de teste: ${testTxIds.length}`);

  if (testTxIds.length) {
    await must('delete test txs', await sb.from('financial_transactions').delete().in('id', testTxIds));
  }

  if (testNeIds.length) {
    await must('delete test NEs', await sb.from('commitment_notes').delete().in('id', testNeIds));
  }

  // Recalcula saldos a partir do ledger restante
  const remaining = await must(
    'remaining txs',
    await sb.from('financial_transactions').select('transaction_type, amount').eq('contract_id', cadimId),
  );

  let committed = 0;
  let executed = 0;
  let invoiced = 0;
  let paid = 0;
  for (const t of remaining ?? []) {
    const amt = Number(t.amount) || 0;
    switch (t.transaction_type) {
      case 'empenho':
        committed += amt;
        break;
      case 'estorno_empenho':
        committed -= amt;
        break;
      case 'execucao':
        executed += amt;
        break;
      case 'faturamento':
        invoiced += amt;
        break;
      case 'pagamento':
        paid += amt;
        break;
      default:
        break;
    }
  }
  committed = Math.max(0, committed);

  await must(
    'recalc CADIM',
    await sb
      .from('contracts')
      .update({
        committed_value: committed,
        executed_value: executed,
        invoiced_value: invoiced,
        paid_value: paid,
        updated_at: new Date().toISOString(),
      })
      .eq('id', cadimId),
  );

  console.log(`  ✓ CADIM recalculado: committed=${committed} executed=${executed} invoiced=${invoiced} paid=${paid}`);
}

async function main() {
  const contracts = await must(
    'list contracts',
    await sb.from('contracts').select('id, contract_number, clients(razao_social)').order('contract_number'),
  );

  console.log('Contratos atuais:');
  for (const c of contracts ?? []) {
    const flag = isTestContractNumber(c.contract_number) ? ' [TESTE]' : ' [MANTER]';
    console.log(`  ${c.contract_number} — ${c.clients?.razao_social ?? '?'}${flag}`);
  }

  const testContracts = (contracts ?? []).filter((c) => isTestContractNumber(c.contract_number));
  for (const c of testContracts) {
    await deleteContractCascade(c.id, c.contract_number);
  }

  const cadim = (contracts ?? []).find((c) => c.contract_number === 'CADIM - 01');
  if (cadim) {
    await cleanCadimTestData(cadim.id);
  }

  const after = await must(
    'list after',
    await sb.from('contracts').select('id, contract_number, committed_value, executed_value, invoiced_value, paid_value, clients(razao_social)'),
  );
  const { count: txLeft } = await sb.from('financial_transactions').select('*', { count: 'exact', head: true });

  console.log('\n=== Resultado ===');
  for (const c of after ?? []) {
    console.log(
      `  ${c.contract_number} | ${c.clients?.razao_social} | emp=${c.committed_value} exec=${c.executed_value} fat=${c.invoiced_value} pago=${c.paid_value}`,
    );
  }
  console.log(`  movimentações restantes: ${txLeft ?? 0}`);
  console.log('\nPronto.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
