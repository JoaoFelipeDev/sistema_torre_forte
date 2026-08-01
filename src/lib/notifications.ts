import { supabase } from './supabase';

export type NotificationType =
  | 'orcamento_enviado'
  | 'orcamento_aprovado'
  | 'orcamento_reprovado'
  | 'os_atualizada'
  | 'os_aberta'
  | 'os_encaminhada'
  | 'os_concluida'
  | 'os_faturada'
  | 'os_paga'
  | 'preventiva_vencendo'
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

async function notifyByRole(
  role: 'gestor' | 'cliente' | 'credenciado',
  type: NotificationType,
  title: string,
  message: string,
  linkModule?: string,
  metadata?: Record<string, unknown>
) {
  await supabase.rpc('notify_users_by_role', {
    p_role: role,
    p_type: type,
    p_title: title,
    p_message: message,
    p_link_module: linkModule ?? null,
    p_metadata: metadata ?? {},
  });
}

export async function notifyGestores(
  title: string,
  message: string,
  type: NotificationType = 'info',
  linkModule?: string,
  metadata?: Record<string, unknown>
) {
  await notifyByRole('gestor', type, title, message, linkModule, metadata);
}

export async function notifyClientUsers(
  clientId: string,
  title: string,
  message: string,
  type: NotificationType = 'info',
  linkModule?: string,
  metadata?: Record<string, unknown>
) {
  await supabase.rpc('notify_users_by_client', {
    p_client_id: clientId,
    p_type: type,
    p_title: title,
    p_message: message,
    p_link_module: linkModule ?? null,
    p_metadata: metadata ?? {},
  });
}

export async function notifyCredenciadoUsers(
  credenciadoId: string,
  title: string,
  message: string,
  type: NotificationType = 'info',
  linkModule?: string,
  metadata?: Record<string, unknown>
) {
  await supabase.rpc('notify_users_by_credenciado', {
    p_credenciado_id: credenciadoId,
    p_type: type,
    p_title: title,
    p_message: message,
    p_link_module: linkModule ?? null,
    p_metadata: metadata ?? {},
  });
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
