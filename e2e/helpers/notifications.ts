import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const E2E_URGENT_NOTIFICATION_TITLE = 'E2E Alerta Urgente Teste';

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

export async function getGestorUserId(): Promise<string | null> {
  const admin = adminClient();
  if (!admin) return null;
  const email = process.env.E2E_EMAIL ?? 'gestor@gmail.com';
  const { data: users } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  const match = users.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  return match?.id ?? null;
}

export async function seedCriticalNotification(userId: string): Promise<string | null> {
  const admin = adminClient();
  if (!admin) return null;

  await cleanupE2eUrgentNotifications(userId);

  const { data, error } = await admin
    .from('notifications')
    .insert({
      user_id: userId,
      type: 'contrato_alerta',
      title: E2E_URGENT_NOTIFICATION_TITLE,
      message: 'Contrato E2E esgotou o saldo — resolva imediatamente.',
      link_module: 'contracts',
      metadata: { level: 'critical', contract_id: 'e2e-test' },
      read_at: null,
    })
    .select('id')
    .single();

  if (error || !data) return null;
  return data.id as string;
}

export async function seedWarningNotification(userId: string): Promise<string | null> {
  const admin = adminClient();
  if (!admin) return null;

  const { data, error } = await admin
    .from('notifications')
    .insert({
      user_id: userId,
      type: 'contrato_alerta',
      title: 'E2E Alerta Atenção',
      message: 'Contrato E2E próximo do limite de empenho.',
      link_module: 'contracts',
      metadata: { level: 'warning' },
      read_at: null,
    })
    .select('id')
    .single();

  if (error || !data) return null;
  return data.id as string;
}

export async function markNotificationReadById(id: string): Promise<void> {
  const admin = adminClient();
  if (!admin) return;
  await admin.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
}

export async function cleanupE2eUrgentNotifications(userId: string): Promise<void> {
  const admin = adminClient();
  if (!admin) return;
  await admin
    .from('notifications')
    .delete()
    .eq('user_id', userId)
    .in('title', [E2E_URGENT_NOTIFICATION_TITLE, 'E2E Alerta Atenção']);
}
