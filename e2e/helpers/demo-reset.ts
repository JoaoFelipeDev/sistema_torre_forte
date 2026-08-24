import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURE_PHOTO = join(__dirname, '../fixtures/test-photo.png');
const FIXTURE_NF = join(__dirname, '../fixtures/test-nf.pdf');
const OS_BUCKET = 'os-attachments';

const DEMO_OS_TITLE = 'Revisão 150 mil km — frota rodoviária';

export function hasDemoResetEnv(): boolean {
  return Boolean(process.env.VITE_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function adminClient() {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function purgeServiceOrderData(admin: ReturnType<typeof createClient>, osId: string, contractId?: string | null) {
  const { data: budgets } = await admin.from('budgets').select('id').eq('service_order_id', osId);
  const budgetIds = (budgets ?? []).map((b) => b.id);
  if (budgetIds.length > 0) {
    await admin.from('budget_items').delete().in('budget_id', budgetIds);
    await admin.from('budgets').delete().eq('service_order_id', osId);
  }

  await admin.from('financial_transactions').delete().eq('service_order_id', osId);
  await admin.from('service_order_attachments').delete().eq('service_order_id', osId);
  await admin.from('service_order_invites').delete().eq('service_order_id', osId);

  if (contractId) {
    await admin.from('contracts').update({
      committed_value: 0,
      updated_at: new Date().toISOString(),
    }).eq('id', contractId);
  }
}

export async function getClientIdForProfileEmail(email: string): Promise<string | null> {
  const admin = adminClient();
  if (!admin) return null;
  const { data: profile } = await admin
    .from('profiles')
    .select('client_id')
    .eq('email', email)
    .maybeSingle();
  return profile?.client_id ?? null;
}

async function clientHasActiveContract(clientId: string): Promise<boolean> {
  const admin = adminClient();
  if (!admin) return false;
  const { count } = await admin
    .from('contracts')
    .select('id', { count: 'exact', head: true })
    .eq('client_id', clientId)
    .eq('status', 'ativo');
  return (count ?? 0) > 0;
}

async function clientHasActiveFleet(clientId: string): Promise<boolean> {
  const admin = adminClient();
  if (!admin) return false;
  const [{ count: vessels }, { count: vehicles }] = await Promise.all([
    admin.from('vessels').select('id', { count: 'exact', head: true }).eq('client_id', clientId).eq('status', 'ativo'),
    admin.from('vehicles').select('id', { count: 'exact', head: true }).eq('client_id', clientId).eq('status', 'ativo'),
  ]);
  return (vessels ?? 0) + (vehicles ?? 0) > 0;
}

/** Perfil cliente com contrato ativo para o fluxo E2E (OS + login alinhados). */
export async function resolveE2EClientForLifecycle(preferredEmail?: string): Promise<{
  clientId: string;
  clientEmail: string;
} | null> {
  const admin = adminClient();
  if (!admin) return null;

  const tryEmail = async (email: string) => {
    const clientId = await getClientIdForProfileEmail(email);
    if (!clientId) return null;
    const [hasContract, hasFleet] = await Promise.all([
      clientHasActiveContract(clientId),
      clientHasActiveFleet(clientId),
    ]);
    if (!hasContract || !hasFleet) return null;
    return { clientId, clientEmail: email };
  };

  if (preferredEmail) {
    const preferred = await tryEmail(preferredEmail);
    if (preferred) return preferred;
  }

  const fallbacks = ['marambaia@gmail.com', 'sebastiao@marambaia.com.br', 'moreno@marambaia.com.br'];
  for (const email of fallbacks) {
    const resolved = await tryEmail(email);
    if (resolved) return resolved;
  }

  const { data: profiles } = await admin
    .from('profiles')
    .select('email, client_id')
    .eq('role', 'cliente')
    .not('client_id', 'is', null);

  for (const profile of profiles ?? []) {
    if (!profile.client_id || !profile.email) continue;
    const [hasContract, hasFleet] = await Promise.all([
      clientHasActiveContract(profile.client_id),
      clientHasActiveFleet(profile.client_id),
    ]);
    if (hasContract && hasFleet) {
      return { clientId: profile.client_id, clientEmail: profile.email };
    }
  }

  return null;
}

/** Remove OS de teste E2E pelo título (limpeza após fluxo com chamado novo). */
export async function deleteServiceOrderByTitle(title: string): Promise<boolean> {
  const admin = adminClient();
  if (!admin) return false;

  const { data: os } = await admin
    .from('service_orders')
    .select('id, contract_id')
    .eq('title', title)
    .maybeSingle();

  if (!os?.id) return false;

  await purgeServiceOrderData(admin, os.id, os.contract_id);
  await admin.from('service_orders').delete().eq('id', os.id);
  return true;
}

/** Reseta OS demo da TransLog para reexecutar o fluxo licitação E2E */
export async function resetDemoOsFlow(): Promise<boolean> {
  const admin = adminClient();
  if (!admin) return false;

  const { data: os } = await admin
    .from('service_orders')
    .select('id, contract_id')
    .eq('title', DEMO_OS_TITLE)
    .maybeSingle();

  if (!os?.id) return false;

  await purgeServiceOrderData(admin, os.id, os.contract_id);

  await admin.from('service_orders').update({
    status: 'aberta',
    credenciado_id: null,
    approved_budget_id: null,
    approved_value: 0,
    approved_at: null,
    execution_deadline: null,
    released_at: null,
    released_by: null,
    invoice_number: null,
    invoice_submitted_at: null,
    invoice_submitted_by: null,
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

  return true;
}

/** Anexos mínimos para o credenciado confirmar NF no E2E (foto + PDF). */
export async function seedInvoiceAttachmentsForOs(
  osNumber: string,
  credenciadoEmail: string,
): Promise<boolean> {
  const admin = adminClient();
  if (!admin) return false;

  const { data: os } = await admin
    .from('service_orders')
    .select('id')
    .eq('os_number', osNumber)
    .maybeSingle();
  if (!os?.id) return false;

  const { data: profile } = await admin
    .from('profiles')
    .select('id')
    .eq('email', credenciadoEmail)
    .maybeSingle();
  if (!profile?.id) return false;

  await admin.from('service_order_attachments').delete().eq('service_order_id', os.id);

  const photoBuffer = readFileSync(FIXTURE_PHOTO);
  const nfBuffer = readFileSync(FIXTURE_NF);
  const photoPath = `${os.id}/e2e-photo.png`;
  const nfPath = `${os.id}/e2e-nf.pdf`;

  await admin.storage.from(OS_BUCKET).upload(photoPath, photoBuffer, {
    upsert: true,
    contentType: 'image/png',
  });
  await admin.storage.from(OS_BUCKET).upload(nfPath, nfBuffer, {
    upsert: true,
    contentType: 'application/pdf',
  });

  const { error } = await admin.from('service_order_attachments').insert([
    {
      service_order_id: os.id,
      file_path: photoPath,
      file_name: 'test-photo.png',
      mime_type: 'image/png',
      file_size: photoBuffer.length,
      category: 'execucao',
      uploaded_by: profile.id,
    },
    {
      service_order_id: os.id,
      file_path: nfPath,
      file_name: 'test-nf.pdf',
      mime_type: 'application/pdf',
      file_size: nfBuffer.length,
      category: 'nota_fiscal',
      uploaded_by: profile.id,
    },
  ]);

  return !error;
}

/** Confirma faturamento via RPC autenticado como credenciado (E2E). */
export async function adminSubmitOsInvoice(
  osNumber: string,
  invoiceNumber: string,
  credenciadoEmail: string,
  credenciadoPassword: string,
): Promise<boolean> {
  await seedInvoiceAttachmentsForOs(osNumber, credenciadoEmail);

  const admin = adminClient();
  if (!admin) return false;

  const { data: os } = await admin
    .from('service_orders')
    .select('id, status')
    .eq('os_number', osNumber)
    .maybeSingle();
  if (!os?.id) return false;

  if (os.status === 'aprovada' || os.status === 'aguardando_liberacao') {
    await admin.from('service_orders').update({
      status: 'em_execucao',
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('id', os.id);
  }

  if (os.status === 'em_execucao' || os.status === 'aguardando_confirmacao_cliente') {
    await admin.from('service_orders').update({
      status: 'finalizada',
      finished_at: new Date().toISOString(),
      client_service_confirmed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('id', os.id);
  }

  const { createSignedInClient } = await import('./supabase-client');
  const client = await createSignedInClient(credenciadoEmail, credenciadoPassword);
  if (!client) return false;

  const { data, error } = await client.rpc('submit_os_invoice', {
    p_os_id: os.id,
    p_invoice_number: invoiceNumber,
  });

  return !error && !!(data as { success?: boolean } | null)?.success;
}

/** Libera execução via service role (evita modal lento no E2E). */
export async function adminReleaseExecution(osNumber: string): Promise<boolean> {
  const admin = adminClient();
  if (!admin) return false;

  const deadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await admin
    .from('service_orders')
    .update({
      status: 'aprovada',
      execution_deadline: deadline,
      released_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('os_number', osNumber)
    .eq('status', 'aguardando_liberacao');

  return !error;
}

export { DEMO_OS_TITLE };
