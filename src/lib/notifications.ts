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

export type NotificationPriority = 'normal' | 'warning' | 'critical';

const LINK_MODULE_ALIASES: Record<string, string> = {
  'credenciado-os': 'service-orders',
  'cliente-dashboard': 'dashboard',
  vehicles: 'preventive-plans',
};

/** Corrige IDs de módulo legados para os IDs reais do App.tsx */
export function normalizeLinkModule(module?: string | null): string | undefined {
  if (!module) return undefined;
  return LINK_MODULE_ALIASES[module] ?? module;
}

export function getNotificationPriority(n: AppNotification): NotificationPriority {
  const level = typeof n.metadata?.level === 'string' ? n.metadata.level : undefined;

  if (n.type === 'contrato_alerta') {
    return level === 'critical' ? 'critical' : 'warning';
  }
  if (n.type === 'preventiva_vencendo') {
    if (level === 'critical' || level === 'overdue') return 'critical';
    const due = n.metadata?.next_due_date as string | undefined;
    if (due && due < new Date().toISOString().slice(0, 10)) return 'critical';
    if (n.message.toLowerCase().includes('atrasad')) return 'critical';
    return 'warning';
  }
  if (n.type === 'os_aberta') return 'critical';
  if (n.type === 'orcamento_enviado' || n.type === 'os_encaminhada' || n.type === 'orcamento_reprovado') {
    return 'warning';
  }
  return 'normal';
}

export function isUrgentNotification(n: AppNotification): boolean {
  return !n.read_at && getNotificationPriority(n) !== 'normal';
}

export function dispatchNotificationsUpdated() {
  window.dispatchEvent(new Event('notifications-updated'));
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
  dispatchNotificationsUpdated();
}

export async function markAllNotificationsRead() {
  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null);
  dispatchNotificationsUpdated();
}

export async function countUnreadNotifications(): Promise<number> {
  const { count } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  return count ?? 0;
}
