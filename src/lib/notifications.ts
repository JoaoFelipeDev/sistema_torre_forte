import { supabase } from './supabase';

export type NotificationType =
  | 'orcamento_enviado'
  | 'orcamento_aprovado'
  | 'orcamento_reprovado'
  | 'os_atualizada'
  | 'abastecimento'
  | 'contrato_alerta'
  | 'info';

export interface AppNotification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  link_module?: string;
  metadata?: Record<string, unknown>;
  read_at?: string;
  created_at: string;
}

async function sendToUser(
  userId: string,
  type: NotificationType,
  title: string,
  message: string,
  linkModule?: string,
  metadata?: Record<string, unknown>
) {
  await supabase.rpc('send_notification', {
    p_user_id: userId,
    p_type: type,
    p_title: title,
    p_message: message,
    p_link_module: linkModule ?? null,
    p_metadata: metadata ?? {},
  });
}

async function notifyProfiles(
  filter: { role?: string; client_id?: string; credenciado_id?: string },
  type: NotificationType,
  title: string,
  message: string,
  linkModule?: string,
  metadata?: Record<string, unknown>
) {
  let query = supabase.from('profiles').select('id');
  if (filter.role) query = query.eq('role', filter.role);
  if (filter.client_id) query = query.eq('client_id', filter.client_id);
  if (filter.credenciado_id) query = query.eq('credenciado_id', filter.credenciado_id);
  const { data } = await query;
  await Promise.all(
    (data ?? []).map((p) => sendToUser(p.id, type, title, message, linkModule, metadata))
  );
}

export async function notifyGestores(
  title: string,
  message: string,
  type: NotificationType = 'info',
  linkModule?: string,
  metadata?: Record<string, unknown>
) {
  await notifyProfiles({ role: 'gestor' }, type, title, message, linkModule, metadata);
}

export async function notifyClientUsers(
  clientId: string,
  title: string,
  message: string,
  type: NotificationType = 'info',
  linkModule?: string,
  metadata?: Record<string, unknown>
) {
  await notifyProfiles({ client_id: clientId }, type, title, message, linkModule, metadata);
}

export async function notifyCredenciadoUsers(
  credenciadoId: string,
  title: string,
  message: string,
  type: NotificationType = 'info',
  linkModule?: string,
  metadata?: Record<string, unknown>
) {
  await notifyProfiles({ credenciado_id: credenciadoId }, type, title, message, linkModule, metadata);
}

export async function fetchNotifications(limit = 20): Promise<AppNotification[]> {
  const { data } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  return (data ?? []) as AppNotification[];
}

export async function markNotificationRead(id: string) {
  await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
}

export async function markAllNotificationsRead() {
  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null);
}

export async function countUnreadNotifications(): Promise<number> {
  const { count } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  return count ?? 0;
}
