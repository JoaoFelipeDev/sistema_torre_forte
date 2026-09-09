import { supabase } from './supabase';
import { ALERT_THRESHOLD } from './finance';
import {
  requestOpenBudgetOs,
  requestOpenContract,
  requestOpenInvoiceOs,
  requestOpenPreventivePlan,
  requestOpenProspeccaoLead,
  requestOpenServiceOrder,
} from '../contexts/NavigationContext';

export type NotificationType =
  | 'orcamento_enviado'
  | 'orcamento_aprovado'
  | 'orcamento_reprovado'
  | 'os_atualizada'
  | 'os_aberta'
  | 'os_encaminhada'
  | 'os_liberada_execucao'
  | 'os_concluida'
  /** Credenciado: cliente confirmou execução — enviar NF e faturar */
  | 'os_pronta_faturar'
  | 'os_aguardando_confirmacao'
  | 'os_faturada'
  | 'os_aguardando_pagamento'
  | 'os_pagamento_enviado'
  | 'os_pagamento_rejeitado'
  | 'os_paga'
  | 'preventiva_vencendo'
  | 'abastecimento'
  | 'contrato_alerta'
  | 'compromisso_lembrete'
  | 'prospeccao_lead'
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
  const leadId = metaString(meta, 'lead_id');

  if (module === 'budgets' && serviceOrderId) {
    requestOpenBudgetOs(serviceOrderId);
  } else if (serviceOrderId && isOsProntaFaturarNotification(n)) {
    requestOpenInvoiceOs(serviceOrderId);
  } else if (serviceOrderId && (module === 'service-orders' || !module)) {
    requestOpenServiceOrder(serviceOrderId);
  } else if (contractId && (module === 'contracts' || n.type === 'contrato_alerta')) {
    requestOpenContract(contractId);
  } else if (preventivePlanId) {
    requestOpenPreventivePlan(preventivePlanId);
  } else if (leadId || module === 'prospeccao') {
    if (leadId) requestOpenProspeccaoLead(leadId);
  }

  if (module) onNavigate(module);
  else if (serviceOrderId) onNavigate('service-orders');
  else if (contractId) onNavigate('contracts');
  else if (preventivePlanId) onNavigate('preventive-plans');
  else if (leadId) onNavigate('prospeccao');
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
  // Gestor: cliente escolheu proposta — liberar execução com prazo
  if (n.type === 'orcamento_aprovado') return 'critical';
  // Credenciado: gestor liberou — iniciar serviço
  if (n.type === 'os_liberada_execucao') return 'critical';
  // Credenciado: cliente confirmou — enviar NF e faturar
  if (n.type === 'os_pronta_faturar') return 'critical';
  // Legado: trigger antigo usava os_concluida para o mesmo aviso
  if (n.type === 'os_concluida' && /envie a nf|faturar/i.test(n.message)) return 'critical';
  // Credenciado: exige ação imediata (diagnóstico/orçamento ou reenvio de proposta)
  if (n.type === 'os_encaminhada' || n.type === 'orcamento_reprovado') return 'critical';
  if (n.type === 'orcamento_enviado') return 'warning';
  if (n.type === 'compromisso_lembrete') return 'warning';
  if (n.type === 'os_aguardando_confirmacao') return 'critical';
  if (
    n.type === 'os_aguardando_pagamento'
    || n.type === 'os_pagamento_enviado'
    || n.type === 'os_pagamento_rejeitado'
  ) {
    return 'critical';
  }
  return 'normal';
}

export function isUrgentNotification(n: AppNotification): boolean {
  return !n.read_at && getNotificationPriority(n) !== 'normal';
}

/**
 * Pendências de ação: clicou no sininho só navega.
 * Só somem quando a pendência é resolvida (proposta enviada, OS tratada, etc.).
 */
export const ACTION_REQUIRED_NOTIFICATION_TYPES = new Set<string>([
  'os_encaminhada',
  'os_aberta',
  'os_liberada_execucao',
  'os_pronta_faturar',
  'orcamento_aprovado',
  'orcamento_enviado',
  'orcamento_reprovado',
  'preventiva_vencendo',
  'contrato_alerta',
  'os_aguardando_confirmacao',
  'os_aguardando_pagamento',
  'os_pagamento_enviado',
  'os_pagamento_rejeitado',
]);

/** Credenciado precisa enviar NF (tipo novo ou legado os_concluida). */
export function isOsProntaFaturarNotification(n: Pick<AppNotification, 'type' | 'message'>): boolean {
  return n.type === 'os_pronta_faturar'
    || (n.type === 'os_concluida' && /envie a nf|faturar/i.test(n.message));
}

export function isActionRequiredNotification(n: Pick<AppNotification, 'type' | 'message'>): boolean {
  return ACTION_REQUIRED_NOTIFICATION_TYPES.has(n.type) || isOsProntaFaturarNotification(n);
}

/** Proposta recusada: credenciado pode ignorar sem reenviar. */
export function isAcknowledgeableNotification(n: Pick<AppNotification, 'type'>): boolean {
  return n.type === 'orcamento_reprovado';
}

export async function acknowledgeNotification(id: string): Promise<void> {
  await markNotificationRead(id);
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
  const { data } = await supabase
    .from('notifications')
    .select('id, type, message')
    .is('read_at', null);

  const ids = (data ?? [])
    .filter((n) => !isActionRequiredNotification(n))
    .map((n) => n.id as string);

  if (ids.length === 0) return;

  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', ids);
  dispatchNotificationsUpdated();
}

/** Status em que o alerta ainda exige ação do destinatário. */
const URGENT_STILL_RELEVANT: Record<string, string[]> = {
  os_aberta: ['aberta', 'em_analise'],
  /**
   * Cotação multi-credenciado: permanece relevante também em aguardando_aprovacao
   * enquanto ESTE credenciado ainda não enviou proposta (ver lógica especial abaixo).
   */
  os_encaminhada: ['aguardando_orcamento', 'aguardando_diagnostico', 'em_analise', 'aguardando_aprovacao'],
  orcamento_enviado: ['aguardando_aprovacao'],
  orcamento_aprovado: ['aguardando_liberacao'],
  /** Credenciado: permanece até iniciar a execução */
  os_liberada_execucao: ['aprovada'],
  /** Credenciado: permanece até enviar NF (status vira faturada) */
  os_pronta_faturar: ['finalizada'],
  orcamento_reprovado: ['aguardando_orcamento', 'aguardando_diagnostico', 'aguardando_aprovacao'],
  os_aguardando_confirmacao: ['aguardando_confirmacao_cliente'],
  os_aguardando_pagamento: ['faturada'],
  os_pagamento_enviado: ['aguardando_validacao_pagamento'],
  os_pagamento_rejeitado: ['faturada'],
};

const OS_ENCAMINHADA_OPEN_STATUSES = new Set([
  'aguardando_orcamento',
  'aguardando_diagnostico',
  'em_analise',
  'aguardando_aprovacao',
]);

export type UrgentCategoryId =
  | 'responder_hoje'
  | 'iniciar_execucao'
  | 'liberar_execucao'
  | 'aguardando_cliente'
  | 'informativo';

export const URGENT_CATEGORY_ORDER: readonly UrgentCategoryId[] = [
  'responder_hoje',
  'iniciar_execucao',
  'liberar_execucao',
  'aguardando_cliente',
  'informativo',
];

export const URGENT_CATEGORY_META: Record<
  UrgentCategoryId,
  { label: string; labelClass: string; cardClass: string }
> = {
  responder_hoje: {
    label: 'Urgente · Responder hoje',
    labelClass: 'text-signal-red-600',
    cardClass: 'border border-accent-gray border-l-4 border-l-signal-red-600 bg-paper',
  },
  iniciar_execucao: {
    label: 'Liberada · Iniciar execução',
    labelClass: 'text-accent-orange',
    cardClass: 'border border-accent-gray border-l-4 border-l-accent-orange bg-paper',
  },
  liberar_execucao: {
    label: 'Liberar execução',
    labelClass: 'text-accent-orange',
    cardClass: 'border border-accent-gray border-l-4 border-l-accent-orange bg-paper',
  },
  aguardando_cliente: {
    label: 'Aguardando escolha do cliente',
    labelClass: 'text-brass-500',
    cardClass: 'border border-accent-gray border-l-4 border-l-brass-500 bg-paper',
  },
  informativo: {
    label: 'Informativo',
    labelClass: 'text-steel-600',
    cardClass: 'border border-accent-gray border-l-4 border-l-steel-400 bg-paper',
  },
};

/** Agrupa pendências urgentes por categoria operacional (gestor / credenciado). */
export function getUrgentNotificationCategory(n: AppNotification): UrgentCategoryId {
  if (n.type === 'os_liberada_execucao') return 'iniciar_execucao';
  if (n.type === 'orcamento_aprovado') return 'liberar_execucao';
  if (
    n.type === 'os_aberta'
    || n.type === 'os_encaminhada'
    || n.type === 'orcamento_reprovado'
    || n.type === 'os_pronta_faturar'
    || (n.type === 'os_concluida' && /envie a nf|faturar/i.test(n.message))
    || n.type === 'os_aguardando_confirmacao'
    || n.type === 'os_aguardando_pagamento'
    || n.type === 'os_pagamento_enviado'
    || n.type === 'os_pagamento_rejeitado'
  ) {
    return 'responder_hoje';
  }
  if (getNotificationPriority(n) === 'critical') return 'responder_hoje';
  if (n.type === 'orcamento_enviado') return 'aguardando_cliente';
  return 'informativo';
}

export function sortUrgentNotifications(items: AppNotification[]): AppNotification[] {
  return [...items].sort((a, b) => {
    const catA = URGENT_CATEGORY_ORDER.indexOf(getUrgentNotificationCategory(a));
    const catB = URGENT_CATEGORY_ORDER.indexOf(getUrgentNotificationCategory(b));
    if (catA !== catB) return catA - catB;
    return b.created_at.localeCompare(a.created_at);
  });
}

export function groupUrgentNotifications(
  items: AppNotification[],
): { category: UrgentCategoryId; items: AppNotification[] }[] {
  const buckets = new Map<UrgentCategoryId, AppNotification[]>(
    URGENT_CATEGORY_ORDER.map((id) => [id, []]),
  );
  for (const n of sortUrgentNotifications(items)) {
    buckets.get(getUrgentNotificationCategory(n))!.push(n);
  }
  return URGENT_CATEGORY_ORDER
    .map((category) => ({ category, items: buckets.get(category)! }))
    .filter((g) => g.items.length > 0);
}

export function getUrgentResolveLabel(n: AppNotification): string {
  if (n.type === 'orcamento_aprovado') return 'Liberar execução';
  if (n.type === 'os_liberada_execucao') return 'Iniciar execução';
  if (n.type === 'os_pronta_faturar' || (n.type === 'os_concluida' && /envie a nf|faturar/i.test(n.message))) {
    return 'Enviar NF e faturar';
  }
  if (n.type === 'os_aberta') return 'Ver chamado';
  if (n.type === 'orcamento_enviado') return 'Ver cotações';
  if (n.type === 'os_encaminhada' || n.type === 'orcamento_reprovado') return 'Enviar proposta';
  if (n.type === 'os_aguardando_pagamento') return 'Pagar nota fiscal';
  if (n.type === 'os_pagamento_enviado') return 'Validar pagamento';
  if (n.type === 'os_pagamento_rejeitado') return 'Reenviar comprovante';
  if (n.type === 'contrato_alerta') return 'Ver contrato';
  if (n.type === 'preventiva_vencendo') return 'Ver preventiva';
  return 'Ir resolver';
}

/** Marca como lidas notificações de lembrete de um compromisso da agenda. */
export async function resolveNotificationsForAppointment(appointmentId: string): Promise<void> {
  const { data } = await supabase
    .from('notifications')
    .select('id, type, metadata')
    .is('read_at', null)
    .eq('type', 'compromisso_lembrete');

  const ids = (data ?? [])
    .filter((n) => {
      const meta = n.metadata as Record<string, unknown> | null;
      return meta?.appointment_id === appointmentId;
    })
    .map((n) => n.id as string);

  if (ids.length === 0) return;

  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', ids);

  dispatchNotificationsUpdated();
}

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
 * Sincroniza alertas de OS:
 * - marca como lidos os que já não exigem ação (status avançou);
 * - reabre os de ação ainda pendentes que tinham sido marcados só por clique.
 *
 * @param credenciadoId Quando informado, `os_encaminhada` só permanece relevante
 * se este credenciado ainda não enviou proposta (cotação multi-oficina).
 */
export async function resolveStaleOsAbertaNotifications(
  notifications: AppNotification[],
  credenciadoId?: string | null,
): Promise<AppNotification[]> {
  const tracked = notifications.filter(
    (n) =>
      typeof n.metadata?.service_order_id === 'string'
      && (n.type in URGENT_STILL_RELEVANT || isOsProntaFaturarNotification(n)),
  );
  if (tracked.length === 0) return notifications;

  const osIds = [...new Set(tracked.map((n) => String(n.metadata!.service_order_id)))];
  const { data: orders } = await supabase
    .from('service_orders')
    .select('id, status')
    .in('id', osIds);

  const statusById = new Map((orders ?? []).map((o) => [o.id as string, o.status as string]));

  const submittedOsIds = new Set<string>();
  if (credenciadoId) {
    const encaminhadaOsIds = tracked
      .filter((n) => n.type === 'os_encaminhada')
      .map((n) => String(n.metadata!.service_order_id));
    if (encaminhadaOsIds.length > 0) {
      const { data: budgets } = await supabase
        .from('budgets')
        .select('service_order_id')
        .eq('credenciado_id', credenciadoId)
        .in('service_order_id', encaminhadaOsIds);
      for (const b of budgets ?? []) {
        if (b.service_order_id) submittedOsIds.add(b.service_order_id as string);
      }
    }
  }

  const stillRelevant = (n: AppNotification) => {
    const osId = String(n.metadata!.service_order_id);
    const status = statusById.get(osId);
    if (!status) return false;
    if (isOsProntaFaturarNotification(n)) return status === 'finalizada';
    if (n.type === 'os_encaminhada') {
      if (!OS_ENCAMINHADA_OPEN_STATUSES.has(status)) return false;
      // Já enviou proposta → aviso resolvido (mesmo se a OS ainda aguarda escolha)
      if (credenciadoId && submittedOsIds.has(osId)) return false;
      return true;
    }
    return URGENT_STILL_RELEVANT[n.type]?.includes(status) ?? false;
  };

  const staleIds = tracked.filter((n) => !n.read_at && !stillRelevant(n)).map((n) => n.id);
  const reopenIds = tracked
    .filter((n) => n.type !== 'orcamento_reprovado' && n.read_at && stillRelevant(n))
    .map((n) => n.id);

  if (staleIds.length > 0) {
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .in('id', staleIds);
  }
  if (reopenIds.length > 0) {
    await supabase
      .from('notifications')
      .update({ read_at: null })
      .in('id', reopenIds);
  }
  if (staleIds.length === 0 && reopenIds.length === 0) return notifications;

  dispatchNotificationsUpdated();
  const staleSet = new Set(staleIds);
  const reopenSet = new Set(reopenIds);
  const now = new Date().toISOString();
  return notifications.map((n) => {
    if (staleSet.has(n.id)) return { ...n, read_at: now };
    if (reopenSet.has(n.id)) return { ...n, read_at: undefined };
    return n;
  });
}

function contractExecutedPct(total: number, executed: number): number {
  if (total <= 0) return 0;
  return (Math.max(0, executed) / total) * 100;
}

/** Alerta de contrato ainda exige ação com base no executado (não empenhado). */
function contractAlertStillRelevant(
  n: AppNotification,
  total: number,
  executed: number,
): boolean {
  const pct = contractExecutedPct(total, executed);
  const level = typeof n.metadata?.level === 'string' ? n.metadata.level : 'warning';
  if (level === 'critical') return pct >= 100;
  return pct >= ALERT_THRESHOLD;
}

/**
 * Marca como lidos alertas de contrato obsoletos (ex.: criados pela regra antiga de empenho).
 */
export async function resolveStaleContractAlertNotifications(
  notifications: AppNotification[],
): Promise<AppNotification[]> {
  const tracked = notifications.filter(
    (n) => n.type === 'contrato_alerta' && typeof n.metadata?.contract_id === 'string',
  );
  if (tracked.length === 0) return notifications;

  const contractIds = [...new Set(tracked.map((n) => String(n.metadata!.contract_id)))];
  const { data: contracts } = await supabase
    .from('contracts')
    .select('id, total_value, executed_value')
    .in('id', contractIds);

  const contractById = new Map(
    (contracts ?? []).map((c) => [
      c.id as string,
      { total: Number(c.total_value) || 0, executed: Number(c.executed_value) || 0 },
    ]),
  );

  const stillRelevant = (n: AppNotification) => {
    const row = contractById.get(String(n.metadata!.contract_id));
    if (!row) return false;
    return contractAlertStillRelevant(n, row.total, row.executed);
  };

  const staleIds = tracked.filter((n) => !n.read_at && !stillRelevant(n)).map((n) => n.id);
  const reopenIds = tracked.filter((n) => n.read_at && stillRelevant(n)).map((n) => n.id);

  if (staleIds.length > 0) {
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .in('id', staleIds);
  }
  if (reopenIds.length > 0) {
    await supabase
      .from('notifications')
      .update({ read_at: null })
      .in('id', reopenIds);
  }
  if (staleIds.length === 0 && reopenIds.length === 0) return notifications;

  dispatchNotificationsUpdated();
  const staleSet = new Set(staleIds);
  const reopenSet = new Set(reopenIds);
  const now = new Date().toISOString();
  return notifications.map((n) => {
    if (staleSet.has(n.id)) return { ...n, read_at: now };
    if (reopenSet.has(n.id)) return { ...n, read_at: undefined };
    return n;
  });
}

/**
 * Marca como lidos lembretes de compromisso obsoletos:
 * - compromisso excluído, concluído ou com data/hora já passada.
 */
export async function resolveStaleAppointmentReminderNotifications(
  notifications: AppNotification[],
): Promise<AppNotification[]> {
  const tracked = notifications.filter(
    (n) => n.type === 'compromisso_lembrete' && typeof n.metadata?.appointment_id === 'string',
  );
  if (tracked.length === 0) return notifications;

  const apptIds = [...new Set(tracked.map((n) => String(n.metadata!.appointment_id)))];
  const { data: appts } = await supabase
    .from('appointments')
    .select('id, starts_at, completed_at')
    .in('id', apptIds);

  const now = new Date();
  const apptById = new Map(
    (appts ?? []).map((a) => [
      a.id as string,
      {
        startsAt: a.starts_at as string,
        completedAt: a.completed_at as string | null,
      },
    ]),
  );

  const stillRelevant = (n: AppNotification) => {
    const row = apptById.get(String(n.metadata!.appointment_id));
    if (!row) return false;
    if (row.completedAt) return false;
    return new Date(row.startsAt) > now;
  };

  const staleIds = tracked.filter((n) => !n.read_at && !stillRelevant(n)).map((n) => n.id);

  if (staleIds.length === 0) return notifications;

  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .in('id', staleIds);

  dispatchNotificationsUpdated();
  const staleSet = new Set(staleIds);
  const readAt = new Date().toISOString();
  return notifications.map((n) => (staleSet.has(n.id) ? { ...n, read_at: readAt } : n));
}

/**
 * Credenciado: cria alerta urgente para OS confirmadas pelo cliente que ainda
 * não têm notificação `os_pronta_faturar` (enviar NF / faturar).
 */
export async function syncMissingOsProntaFaturarNotifications(credenciadoId: string): Promise<boolean> {
  const { data: orders } = await supabase
    .from('service_orders')
    .select('id, os_number, title')
    .eq('credenciado_id', credenciadoId)
    .eq('status', 'finalizada')
    .not('client_service_confirmed_at', 'is', null)
    .is('invoice_submitted_at', null);

  if (!orders?.length) return false;

  const { data: existing } = await supabase
    .from('notifications')
    .select('id, type, message, metadata')
    .is('read_at', null)
    .in('type', ['os_pronta_faturar', 'os_concluida']);

  const covered = new Set<string>();
  for (const n of existing ?? []) {
    const meta = n.metadata as Record<string, unknown> | null;
    const osId = typeof meta?.service_order_id === 'string' ? meta.service_order_id : null;
    if (!osId) continue;
    if (isOsProntaFaturarNotification(n as AppNotification)) {
      covered.add(osId);
    }
  }

  let created = false;
  for (const os of orders) {
    if (covered.has(os.id)) continue;
    await notifyCredenciadoUsers(
      credenciadoId,
      `Enviar NF e faturar — ${os.os_number}`,
      `O cliente confirmou a execução. Envie a nota fiscal ou documento e fatura a OS: ${os.title}.`,
      'os_pronta_faturar',
      'service-orders',
      { service_order_id: os.id, os_number: os.os_number, level: 'critical' },
    );
    created = true;
  }

  return created;
}

/**
 * Credenciado: cria alerta urgente para OS já liberadas (aprovada) que ainda
 * não têm notificação `os_liberada_execucao` pendente (ex.: liberadas antes do fix).
 */
export async function syncMissingOsLiberadaNotifications(credenciadoId: string): Promise<boolean> {
  const { data: orders } = await supabase
    .from('service_orders')
    .select('id, os_number, title, execution_deadline')
    .eq('credenciado_id', credenciadoId)
    .eq('status', 'aprovada');

  if (!orders?.length) return false;

  const { data: existing } = await supabase
    .from('notifications')
    .select('metadata')
    .eq('type', 'os_liberada_execucao')
    .is('read_at', null);

  const covered = new Set(
    (existing ?? [])
      .map((n) => {
        const meta = n.metadata as Record<string, unknown> | null;
        return typeof meta?.service_order_id === 'string' ? meta.service_order_id : null;
      })
      .filter((id): id is string => !!id),
  );

  let created = false;
  for (const os of orders) {
    if (covered.has(os.id)) continue;
    const prazo = os.execution_deadline
      ? ` Prazo: ${new Date(os.execution_deadline).toLocaleString('pt-BR')}.`
      : '';
    await notifyCredenciadoUsers(
      credenciadoId,
      `Liberada para execução — ${os.os_number}`,
      `O gestor liberou a execução.${prazo} Inicie o serviço: ${os.title}.`,
      'os_liberada_execucao',
      'service-orders',
      { service_order_id: os.id, os_number: os.os_number },
    );
    created = true;
  }
  return created;
}

/**
 * Credenciado: recria alerta de cotação para convites ainda sem proposta
 * (ex.: outro credenciado já enviou e o status foi para aguardando_aprovacao).
 */
export async function syncMissingOsEncaminhadaNotifications(credenciadoId: string): Promise<boolean> {
  const { data: invites } = await supabase
    .from('service_order_invites')
    .select('service_order_id')
    .eq('credenciado_id', credenciadoId);

  const inviteIds = [...new Set((invites ?? []).map((i) => i.service_order_id as string).filter(Boolean))];
  if (inviteIds.length === 0) return false;

  const { data: orders } = await supabase
    .from('service_orders')
    .select('id, os_number, title, status')
    .in('id', inviteIds)
    .in('status', [...OS_ENCAMINHADA_OPEN_STATUSES]);

  if (!orders?.length) return false;

  const { data: myBudgets } = await supabase
    .from('budgets')
    .select('service_order_id')
    .eq('credenciado_id', credenciadoId)
    .in('service_order_id', orders.map((o) => o.id));

  const submitted = new Set((myBudgets ?? []).map((b) => b.service_order_id as string));

  const { data: existing } = await supabase
    .from('notifications')
    .select('metadata')
    .eq('type', 'os_encaminhada')
    .is('read_at', null);

  const covered = new Set(
    (existing ?? [])
      .map((n) => {
        const meta = n.metadata as Record<string, unknown> | null;
        return typeof meta?.service_order_id === 'string' ? meta.service_order_id : null;
      })
      .filter((id): id is string => !!id),
  );

  let created = false;
  for (const os of orders) {
    if (submitted.has(os.id) || covered.has(os.id)) continue;
    await notifyCredenciadoUsers(
      credenciadoId,
      `Nova solicitação — ${os.os_number}`,
      `Cotação aberta. Envie diagnóstico e orçamento: ${os.title}.`,
      'os_encaminhada',
      'service-orders',
      { service_order_id: os.id, os_number: os.os_number, level: 'critical' },
    );
    created = true;
  }
  return created;
}

/** Sincroniza pendências urgentes com o estado atual de OS, contratos e compromissos. */
export async function resolveStaleUrgentNotifications(
  notifications: AppNotification[],
  credenciadoId?: string | null,
): Promise<AppNotification[]> {
  let result = await resolveStaleOsAbertaNotifications(notifications, credenciadoId);
  result = await resolveStaleContractAlertNotifications(result);
  result = await resolveStaleAppointmentReminderNotifications(result);
  return result;
}

export async function countUnreadNotifications(): Promise<number> {
  const { count } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  return count ?? 0;
}
