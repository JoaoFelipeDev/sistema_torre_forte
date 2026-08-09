import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const E2E_PREVENTIVE_PLAN_TITLE = 'E2E Preventiva OS Integration';
export const E2E_PREVENTIVE_OS_TITLE_PREFIX = 'Preventiva: E2E Preventiva OS Integration';

export const E2E_METER_AT_OPEN = 100;
export const E2E_INTERVAL_HOURS = 100;
export const E2E_METER_AT_COMPLETION = 105;
export const E2E_EXPECTED_NEXT_DUE = E2E_METER_AT_COMPLETION + E2E_INTERVAL_HOURS;

export function hasServiceRoleEnv(): boolean {
  return Boolean(process.env.VITE_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function adminClient(): SupabaseClient | null {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function setupPreventiveOsFixture(): Promise<{
  planId: string;
  clientId: string;
  contractId: string;
  credenciadoId: string;
} | null> {
  const admin = adminClient();
  if (!admin) return null;

  const { data: vessel } = await admin
    .from('vessels')
    .select('id, client_id, contract_id')
    .eq('status', 'ativo')
    .not('contract_id', 'is', null)
    .limit(1)
    .maybeSingle();

  if (!vessel?.client_id) return null;

  const { data: contract } = await admin
    .from('contracts')
    .select('id')
    .eq('client_id', vessel.client_id)
    .eq('status', 'ativo')
    .limit(1)
    .maybeSingle();

  if (!contract?.id) return null;

  const { data: credenciado } = await admin
    .from('credenciados')
    .select('id')
    .eq('status', 'ativo')
    .limit(1)
    .maybeSingle();

  if (!credenciado?.id) return null;

  const { data: existingPlan } = await admin
    .from('preventive_plans')
    .select('id')
    .eq('title', E2E_PREVENTIVE_PLAN_TITLE)
    .maybeSingle();

  const planPayload = {
    client_id: vessel.client_id,
    asset_type: 'embarcacao' as const,
    vessel_id: vessel.id,
    vehicle_id: null,
    machine_id: null,
    aircraft_id: null,
    title: E2E_PREVENTIVE_PLAN_TITLE,
    description: 'Plano E2E — integração OS preventiva',
    interval_type: 'horas',
    interval_value: E2E_INTERVAL_HOURS,
    last_done_value: null,
    last_done_date: null,
    next_due_value: E2E_METER_AT_OPEN,
    next_due_date: null,
    active: true,
    updated_at: new Date().toISOString(),
  };

  let planId: string;
  if (existingPlan?.id) {
    await admin.from('preventive_plans').update(planPayload).eq('id', existingPlan.id);
    planId = existingPlan.id;
  } else {
    const { data: created, error } = await admin.from('preventive_plans').insert(planPayload).select('id').single();
    if (error || !created) return null;
    planId = created.id;
  }

  await cleanupPreventiveOsFixture(planId);
  return {
    planId,
    clientId: vessel.client_id,
    contractId: contract.id,
    credenciadoId: credenciado.id,
  };
}

export async function cleanupPreventiveOsFixture(planId: string): Promise<void> {
  const admin = adminClient();
  if (!admin) return;

  const { data: orders } = await admin
    .from('service_orders')
    .select('id')
    .eq('preventive_plan_id', planId);

  for (const os of orders ?? []) {
    const { data: budgets } = await admin.from('budgets').select('id').eq('service_order_id', os.id);
    const budgetIds = (budgets ?? []).map((b) => b.id);
    if (budgetIds.length > 0) {
      await admin.from('budget_items').delete().in('budget_id', budgetIds);
      await admin.from('budgets').delete().in('id', budgetIds);
    }
    await admin.from('service_orders').delete().eq('id', os.id);
  }

  await admin.from('preventive_plans').update({
    last_done_value: null,
    last_done_date: null,
    next_due_value: E2E_METER_AT_OPEN,
    next_due_date: null,
    updated_at: new Date().toISOString(),
  }).eq('id', planId);
}

export async function getPlanNextDueValue(planId: string): Promise<number | null> {
  const admin = adminClient();
  if (!admin) return null;
  const { data } = await admin.from('preventive_plans').select('next_due_value').eq('id', planId).maybeSingle();
  return data?.next_due_value ?? null;
}

/** Avança OS para "aprovada" com orçamento aprovado (bypass UI de orçamento). */
export async function fastForwardOsToApproved(
  osId: string,
  credenciadoId: string,
): Promise<string | null> {
  const admin = adminClient();
  if (!admin) return null;

  await admin.from('service_orders').update({
    credenciado_id: credenciadoId,
    status: 'aguardando_orcamento',
    approved_budget_id: null,
    approved_value: 0,
    updated_at: new Date().toISOString(),
  }).eq('id', osId);

  const { data: budget, error: budgetErr } = await admin.from('budgets').insert({
    service_order_id: osId,
    credenciado_id: credenciadoId,
    total_parts: 500,
    total_services: 300,
    total_labor: 200,
    status: 'pendente',
  }).select('id').single();

  if (budgetErr || !budget) return null;

  await admin.from('budget_items').insert({
    budget_id: budget.id,
    item_type: 'servico',
    description: 'E2E preventiva — revisão motor',
    quantity: 1,
    unit_price: 1000,
  });

  const gestorEmail = process.env.E2E_EMAIL ?? 'gestor@gmail.com';
  const gestorPassword = process.env.E2E_PASSWORD ?? '123456';
  const gestor = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: authErr } = await gestor.auth.signInWithPassword({ email: gestorEmail, password: gestorPassword });
  if (authErr) return null;

  const { error: rpcErr } = await gestor.rpc('approve_budget', { p_budget_id: budget.id });
  if (rpcErr) return null;

  return budget.id;
}

export async function findOsIdByPlanId(planId: string): Promise<string | null> {
  const admin = adminClient();
  if (!admin) return null;
  const { data } = await admin
    .from('service_orders')
    .select('id')
    .eq('preventive_plan_id', planId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

export async function getOsMeterAtCompletion(osId: string): Promise<number | null> {
  const admin = adminClient();
  if (!admin) return null;
  const { data } = await admin.from('service_orders').select('meter_at_completion').eq('id', osId).maybeSingle();
  return data?.meter_at_completion != null ? Number(data.meter_at_completion) : null;
}
