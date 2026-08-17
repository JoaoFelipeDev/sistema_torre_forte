import { supabase } from './supabase';
import {
  requestOpenBudgetOs,
  requestOpenContract,
  requestOpenPreventivePlan,
  requestOpenServiceOrder,
} from '../contexts/NavigationContext';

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

function metaString(metadata: Record<string, unknown> | undefined, key: string): string | undefined {
  const value = metadata?.[key];
  return typeof value === 'string' && value.trim() ? value : undefined;
}

/**
 * Navega para o módulo da notificação e sinaliza abertura do item específico
 * (OS, contrato, plano preventivo ou grupo de cotações).
 */
export function navigateToNotification(
  n: AppNotification,
  onNavigate: (module: string) => void,
): void {
  const module = normalizeLinkModule(n.link_module) ?? n.link_module;
  const meta = n.metadata ?? {};

  const serviceOrderId = metaString(meta, 'service_order_id');
  const contractId = metaString(meta, 'contract_id');
  const preventivePlanId = metaString(meta, 'preventive_plan_id');

  if (module === 'budgets' && serviceOrderId) {
    requestOpenBudgetOs(serviceOrderId);
  } else if (serviceOrderId && (module === 'service-orders' || !module)) {
    requestOpenServiceOrder(serviceOrderId);
  } else if (contractId && (module === 'contracts' || n.type === 'contrato_alerta')) {
    requestOpenContract(contractId);
  } else if (preventivePlanId) {
    requestOpenPreventivePlan(preventivePlanId);
  }

  if (module) onNavigate(module);
  else if (serviceOrderId) onNavigate('service-orders');
  else if (contractId) onNavigate('contracts');
  else if (preventivePlanId) onNavigate('preventive-plans');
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

/** Status em que o alerta ainda exige ação do destinatário. */
const URGENT_STILL_RELEVANT: Record<string, string[]> = {
  os_aberta: ['aberta', 'em_analise'],
  os_encaminhada: ['aguardando_orcamento', 'aguardando_diagnostico', 'em_analise'],
  orcamento_enviado: ['aguardando_aprovacao'],
  orcamento_reprovado: ['aguardando_orcamento', 'aguardando_diagnostico', 'aguardando_aprovacao'],
};

/** Marca como lidas notificações de um chamado (ex.: após direcionar cotação). */
export async function resolveNotificationsForServiceOrder(
  serviceOrderId: string,
  types: string[] = ['os_aberta'],
): Promise<void> {
  const { data } = await supabase
    .from('notifications')
    .select('id, type, metadata')
    .is('read_at', null)
    .in('type', types);

  const ids = (data ?? [])
    .filter((n) => {
      const meta = n.metadata as Record<string, unknown> | null;
      return meta?.service_order_id === serviceOrderId;
    })
    .map((n) => n.id as string);

  if (ids.length === 0) return;

  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', ids);

  dispatchNotificationsUpdated();
}

/**
 * Remove alertas urgentes obsoletos (gestor, cliente e credenciado)
 * quando a OS já saiu do status que exigia aquela ação.
 */
export async function resolveStaleOsAbertaNotifications(
  notifications: AppNotification[],
): Promise<AppNotification[]> {
  const candidates = notifications.filter(
    (n) => !n.read_at && n.type in URGENT_STILL_RELEVANT && typeof n.metadata?.service_order_id === 'string',
  );
  if (candidates.length === 0) return notifications;

  const osIds = [...new Set(candidates.map((n) => String(n.metadata!.service_order_id)))];
  const { data: orders } = await supabase
    .from('service_orders')
    .select('id, status')
    .in('id', osIds);

  const statusById = new Map((orders ?? []).map((o) => [o.id as string, o.status as string]));

  const staleIds = candidates
    .filter((n) => {
      const osId = String(n.metadata!.service_order_id);
      const status = statusById.get(osId);
      if (!status) return true;
      return !URGENT_STILL_RELEVANT[n.type].includes(status);
    })
    .map((n) => n.id);

  if (staleIds.length === 0) return notifications;

  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', staleIds);

  dispatchNotificationsUpdated();
  const staleSet = new Set(staleIds);
  return notifications.filter((n) => !staleSet.has(n.id));
}

export async function countUnreadNotifications(): Promise<number> {
  const { count } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  return count ?? 0;
}
