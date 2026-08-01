import { createClient } from '@supabase/supabase-js';

const DEMO_OS_TITLE = 'Revisão 150 mil km — frota rodoviária';

export function hasDemoResetEnv(): boolean {
  return Boolean(process.env.VITE_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** Reseta OS demo da TransLog para reexecutar o fluxo licitação E2E */
export async function resetDemoOsFlow(): Promise<boolean> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return false;

  const admin = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: os } = await admin
    .from('service_orders')
    .select('id, contract_id')
    .eq('title', DEMO_OS_TITLE)
    .maybeSingle();

  if (!os?.id) return false;

  const { data: budgets } = await admin.from('budgets').select('id').eq('service_order_id', os.id);
  const budgetIds = (budgets ?? []).map((b) => b.id);
  if (budgetIds.length > 0) {
    await admin.from('budget_items').delete().in('budget_id', budgetIds);
    await admin.from('budgets').delete().eq('service_order_id', os.id);
  }

  await admin.from('service_orders').update({
    status: 'aberta',
    credenciado_id: null,
    approved_value: 0,
    approved_at: null,
    updated_at: new Date().toISOString(),
  }).eq('id', os.id);

  const { data: creds } = await admin
    .from('credenciados')
    .select('id')
    .in('cnpj', [
      '11.111.111/0001-01',
      '11.111.111/0001-02',
      '11.111.111/0001-03',
      '22.222.222/0001-01',
      '22.222.222/0001-02',
    ]);

  if (creds?.length) {
    await admin.from('service_order_invites').upsert(
      creds.map((c) => ({ service_order_id: os.id, credenciado_id: c.id })),
      { onConflict: 'service_order_id,credenciado_id' },
    );
  }

  const { data: contract } = await admin
    .from('contracts')
    .select('committed_value')
    .eq('id', os.contract_id)
    .maybeSingle();

  if (contract && Number(contract.committed_value) > 0) {
    await admin.from('contracts').update({
      committed_value: 0,
      updated_at: new Date().toISOString(),
    }).eq('id', os.contract_id);
  }

  return true;
}

export { DEMO_OS_TITLE };
