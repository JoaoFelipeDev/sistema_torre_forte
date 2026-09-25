import { AssetType, MaintenanceType, OsStatus, ServiceOrder } from '../types';
import { OS_STATUS_LABELS, formatDatetime, getMaintenanceTypeLabel } from './utils';
import { computePaymentDueDate } from './credenciado-finance';
import { notifyClientUsers, notifyCredenciadoUsers, notifyGestores } from './notifications';
import { supabase } from './supabase';

export interface OsNotifyContext {
  id: string;
  os_number: string;
  title: string;
  client_id: string;
  credenciado_id?: string | null;
  client_name?: string;
  asset_label?: string;
  maintenance_type?: string;
  priority?: string;
  description?: string;
  opened_at?: string;
}

/** Dados mínimos da OS com relações opcionais para montar avisos detalhados. */
export type OsNotifySource = Pick<ServiceOrder, 'id' | 'os_number' | 'title' | 'client_id'> & {
  credenciado_id?: string | null;
  maintenance_type?: MaintenanceType | string;
  priority?: string;
  description?: string | null;
  opened_at?: string | null;
  created_at?: string;
  asset_type?: AssetType | string;
  clients?: { razao_social?: string } | null;
  vehicles?: { plate?: string; brand?: string; model?: string } | null;
  vessels?: { name?: string } | null;
};

export const OS_NOTIFY_SELECT =
  'id, os_number, title, client_id, credenciado_id, maintenance_type, priority, description, opened_at, created_at, asset_type, clients(razao_social), vehicles(plate, brand, model), vessels(name)';

export async function fetchOsNotifySource(serviceOrderId: string): Promise<OsNotifySource | null> {
  const { data } = await supabase
    .from('service_orders')
    .select(OS_NOTIFY_SELECT)
    .eq('id', serviceOrderId)
    .maybeSingle();
  return (data as OsNotifySource | null) ?? null;
}

function truncate(text: string, max: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

function maintenanceLabel(type?: string): string {
  if (!type) return '';
  const label = getMaintenanceTypeLabel(type);
  return label === '—' ? '' : label;
}

function priorityLabel(priority?: string): string | null {
  if (!priority || priority === 'normal') return null;
  const labels: Record<string, string> = {
    baixa: 'Baixa',
    normal: 'Normal',
    alta: 'Alta',
    urgente: 'Urgente',
  };
  return labels[priority] ?? priority;
}

export function formatOsAssetLabel(source: OsNotifySource): string | undefined {
  if (source.vehicles) {
    const parts = [source.vehicles.plate, source.vehicles.brand, source.vehicles.model].filter(Boolean);
    if (parts.length > 0) return parts.join(' — ');
  }
  if (source.vessels?.name) return source.vessels.name;
  if (source.asset_type === 'veiculo') return 'Veículo';
  if (source.asset_type === 'embarcacao') return 'Embarcação';
  return undefined;
}

export function buildOsNotifyContext(source: OsNotifySource): OsNotifyContext {
  return {
    id: source.id,
    os_number: source.os_number,
    title: source.title,
    client_id: source.client_id,
    credenciado_id: source.credenciado_id,
    client_name: source.clients?.razao_social?.trim() || undefined,
    asset_label: formatOsAssetLabel(source),
    maintenance_type: source.maintenance_type,
    priority: source.priority,
    description: source.description?.trim() || undefined,
    opened_at: source.opened_at ?? source.created_at ?? undefined,
  };
}

function osContextLine(os: OsNotifyContext): string {
  const parts: string[] = [];
  if (os.client_name) parts.push(os.client_name);
  if (os.asset_label) parts.push(os.asset_label);
  const maint = maintenanceLabel(os.maintenance_type);
  if (maint) parts.push(maint);
  const pri = priorityLabel(os.priority);
  if (pri) parts.push(`Prioridade ${pri}`);
  return parts.join(' · ');
}

function osMetadata(os: OsNotifyContext): Record<string, unknown> {
  return {
    service_order_id: os.id,
    os_number: os.os_number,
    ...(os.client_name ? { client_name: os.client_name } : {}),
    ...(os.asset_label ? { asset_label: os.asset_label } : {}),
    ...(os.opened_at ? { opened_at: os.opened_at } : {}),
  };
}

function whenLabel(iso?: string): string {
  return formatDatetime(iso ?? new Date().toISOString());
}

/** OS faturada com vencimento de pagamento ao credenciado já passado. */
export function isOsOverdue(
  os: Pick<ServiceOrder, 'status' | 'payment_due_date' | 'invoiced_at' | 'invoice_submitted_at'>,
  paymentDays = 45,
): boolean {
  if (os.status !== 'faturada' && os.status !== 'aguardando_validacao_pagamento') return false;
  let due = os.payment_due_date ?? null;
  if (!due) {
    const from = os.invoiced_at ?? os.invoice_submitted_at;
    const computed = computePaymentDueDate(from, paymentDays);
    due = computed ? computed.toISOString().slice(0, 10) : null;
  }
  if (!due) return false;
  return new Date(`${due}T12:00:00`) < new Date(new Date().toDateString());
}

export function osDueDate(
  os: Pick<ServiceOrder, 'payment_due_date' | 'invoiced_at' | 'invoice_submitted_at'>,
  paymentDays = 45,
): string | null {
  if (os.payment_due_date) return os.payment_due_date;
  const from = os.invoiced_at ?? os.invoice_submitted_at;
  const computed = computePaymentDueDate(from, paymentDays);
  return computed ? computed.toISOString().slice(0, 10) : null;
}

/** Ordem do fluxo operacional — usada nos botões de transição do gestor. */
export const ALL_OS_STATUSES: readonly OsStatus[] = [
  'aberta',
  'em_analise',
  'aguardando_diagnostico',
  'aguardando_orcamento',
  'aguardando_aprovacao',
  'aguardando_liberacao',
  'aprovada',
  'em_execucao',
  'aguardando_confirmacao_cliente',
  'finalizada',
  'faturada',
  'aguardando_validacao_pagamento',
  'paga',
  'reprovada',
  'cancelada',
];

const CLIENT_NOTIFY_STATUSES: OsStatus[] = [
  'em_analise',
  'aguardando_diagnostico',
  'aguardando_orcamento',
  'aguardando_aprovacao',
  'aguardando_liberacao',
  'aprovada',
  'em_execucao',
  'aguardando_confirmacao_cliente',
  'finalizada',
  'faturada',
  'aguardando_validacao_pagamento',
  'paga',
  'cancelada',
  'reprovada',
];

const CREDENCIADO_NOTIFY_STATUSES: OsStatus[] = [
  'aprovada',
  'em_execucao',
  'reprovada',
  'cancelada',
];

/** Marcos tratados pelo trigger DB `notify_os_status_milestone` (migration 15). */
const DB_MILESTONE_STATUSES: OsStatus[] = [
  'finalizada',
  'faturada',
  'aguardando_validacao_pagamento',
  'paga',
];

export async function notifyChamadoAberto(source: OsNotifySource, openedBy: 'cliente' | 'gestor') {
  const os = buildOsNotifyContext(source);
  const when = whenLabel(os.opened_at);
  const contextLine = osContextLine(os);
  const subject = truncate(os.title, 80);
  const detail = os.description ? truncate(os.description, 100) : subject;

  let message: string;
  if (openedBy === 'cliente') {
    const who = os.client_name ?? 'Cliente';
    message = `${who} abriu chamado em ${when}`;
    if (contextLine) message += ` — ${contextLine}`;
    if (detail) message += `. ${detail}`;
  } else {
    message = `Chamado criado pela gestão em ${when}`;
    if (contextLine) message += ` — ${contextLine}`;
    if (detail) message += `. ${detail}`;
  }

  await notifyGestores(
    `Novo chamado — ${os.os_number}`,
    message,
    'os_aberta',
    'service-orders',
    osMetadata(os),
  );
}

export async function notifyOsEncaminhada(source: OsNotifySource, credenciadoNome?: string) {
  const os = buildOsNotifyContext(source);
  if (!os.credenciado_id) return;

  const when = whenLabel();
  const contextLine = osContextLine(os);
  const subject = truncate(os.title, 80);
  const detail = os.description ? truncate(os.description, 100) : subject;

  let credMessage = `Encaminhada em ${when}`;
  if (contextLine) credMessage += ` — ${contextLine}`;
  if (detail) credMessage += `. ${detail}`;
  credMessage += '. Envie diagnóstico e orçamento.';

  const credMsg = credenciadoNome ? ` para ${credenciadoNome}` : '';
  let clientMessage = `${os.os_number} encaminhada em ${when}${credMsg} para análise`;
  if (contextLine) clientMessage += ` — ${contextLine}`;
  if (detail) clientMessage += `. ${detail}`;

  await Promise.all([
    notifyCredenciadoUsers(
      os.credenciado_id,
      `Nova solicitação — ${os.os_number}`,
      credMessage,
      'os_encaminhada',
      'service-orders',
      osMetadata(os),
    ),
    notifyClientUsers(
      os.client_id,
      `Chamado encaminhado — ${os.os_number}`,
      clientMessage,
      'os_atualizada',
      'service-orders',
      osMetadata(os),
    ),
  ]);
}

export async function notifyOsStatusChange(
  source: OsNotifySource,
  newStatus: OsStatus,
  options?: {
    notifyClient?: boolean;
    notifyGestor?: boolean;
    notifyCredenciado?: boolean;
    extra?: string;
  },
) {
  if (DB_MILESTONE_STATUSES.includes(newStatus)) {
    return;
  }

  const os = buildOsNotifyContext(source);
  const label = OS_STATUS_LABELS[newStatus] ?? newStatus;
  const contextLine = osContextLine(os);
  const when = whenLabel();
  let msg = `${os.os_number} atualizada em ${when} para "${label}"`;
  if (contextLine) msg += ` — ${contextLine}`;
  if (options?.extra) msg += `. ${options.extra}`;
  else if (os.title) msg += `. ${truncate(os.title, 80)}`;

  const tasks: Promise<void>[] = [];

  if (options?.notifyClient !== false && CLIENT_NOTIFY_STATUSES.includes(newStatus)) {
    tasks.push(
      notifyClientUsers(
        os.client_id,
        `OS ${os.os_number} atualizada`,
        msg,
        'os_atualizada',
        'service-orders',
        { ...osMetadata(os), status: newStatus },
      ),
    );
  }

  if (options?.notifyGestor) {
    tasks.push(
      notifyGestores(
        `OS ${os.os_number} — ${label}`,
        msg,
        'os_atualizada',
        'service-orders',
        { ...osMetadata(os), status: newStatus },
      ),
    );
  }

  if (
    options?.notifyCredenciado !== false &&
    os.credenciado_id &&
    CREDENCIADO_NOTIFY_STATUSES.includes(newStatus)
  ) {
    tasks.push(
      notifyCredenciadoUsers(
        os.credenciado_id,
        `OS ${os.os_number} — ${label}`,
        msg,
        'os_atualizada',
        'service-orders',
        { ...osMetadata(os), status: newStatus },
      ),
    );
  }

  await Promise.all(tasks);
}

function appendProposalNotes(message: string, notes?: string | null): string {
  const trimmed = notes?.trim();
  if (!trimmed) return message;
  const snippet = trimmed.length > 160 ? `${trimmed.slice(0, 157)}…` : trimmed;
  return `${message} Obs. da oficina: ${snippet}`;
}

export async function notifyOrcamentoEnviadoParaCliente(
  source: OsNotifySource,
  valor: string,
  credenciadoNome?: string,
  proposalNotes?: string | null,
) {
  const os = buildOsNotifyContext(source);
  const when = whenLabel();
  const contextLine = osContextLine(os);
  const cred = credenciadoNome ? ` (${credenciadoNome})` : '';

  let message = `Proposta de ${valor}${cred} recebida em ${when}`;
  if (contextLine) message += ` — ${contextLine}`;
  message += '. Compare as opções em Cotações.';
  message = appendProposalNotes(message, proposalNotes);

  await notifyClientUsers(
    os.client_id,
    `Nova proposta — ${os.os_number}`,
    message,
    'orcamento_enviado',
    'budgets',
    osMetadata(os),
  );
}

/** Fluxo 2: credenciado envia proposta → alerta gestor e cliente */
export async function notifyPropostaEnviada(
  source: OsNotifySource,
  valor: string,
  credenciadoNome?: string,
  proposalNotes?: string | null,
) {
  const os = buildOsNotifyContext(source);
  const when = whenLabel();
  const contextLine = osContextLine(os);
  const cred = credenciadoNome ?? 'Credenciado';

  let gestorMessage = `${cred} enviou proposta de ${valor} em ${when}`;
  if (contextLine) gestorMessage += ` — ${contextLine}`;
  gestorMessage += '. Aguardando escolha do cliente.';
  gestorMessage = appendProposalNotes(gestorMessage, proposalNotes);

  await Promise.all([
    notifyGestores(
      `Proposta recebida — ${os.os_number}`,
      gestorMessage,
      'orcamento_enviado',
      'budgets',
      osMetadata(os),
    ),
    notifyOrcamentoEnviadoParaCliente(source, valor, credenciadoNome, proposalNotes),
  ]);
}

/** Fluxo 3: cliente escolhe proposta → alerta gestor (credenciado será avisado pelo gestor) */
export async function notifyClienteEscolheuProposta(
  source: OsNotifySource,
  valor: string,
  credenciadoNome?: string,
) {
  const os = buildOsNotifyContext(source);
  const when = whenLabel();
  const contextLine = osContextLine(os);
  const cred = credenciadoNome ? ` (${credenciadoNome})` : '';

  let message = `Proposta de ${valor}${cred} escolhida em ${when}`;
  if (contextLine) message += ` — ${contextLine}`;
  message += '. Defina o prazo e notifique o credenciado.';

  await notifyGestores(
    `Liberar execução — ${os.os_number}`,
    message,
    'orcamento_aprovado',
    'service-orders',
    osMetadata(os),
  );
}

/** Cliente confirmou execução → credenciado deve enviar NF e faturar */
export async function notifyCredenciadoProntaFaturar(source: OsNotifySource) {
  const os = buildOsNotifyContext(source);
  if (!os.credenciado_id) return;

  const when = whenLabel();
  const contextLine = osContextLine(os);

  let message = `Cliente confirmou a execução em ${when}. Envie a nota fiscal ou documento e fatura a OS`;
  if (contextLine) message += ` — ${contextLine}`;
  message += `: ${truncate(os.title, 80)}.`;

  await notifyCredenciadoUsers(
    os.credenciado_id,
    `Enviar NF e faturar — ${os.os_number}`,
    message,
    'os_pronta_faturar',
    'service-orders',
    { ...osMetadata(os), level: 'critical' },
  );
}

/** Fluxo 3: gestor libera execução com prazo → alerta credenciado */
export async function notifyCredenciadoLiberacao(
  source: OsNotifySource,
  prazoLabel: string,
  observacoes?: string,
) {
  const os = buildOsNotifyContext(source);
  if (!os.credenciado_id) return;

  const when = whenLabel();
  const contextLine = osContextLine(os);
  const extra = observacoes ? ` Observações: ${observacoes}` : '';

  let message = `Execução liberada em ${when}. Prazo: ${prazoLabel}`;
  if (contextLine) message += ` — ${contextLine}`;
  message += `. ${truncate(os.title, 80)}.${extra}`;

  await notifyCredenciadoUsers(
    os.credenciado_id,
    `Liberada para execução — ${os.os_number}`,
    message,
    'os_liberada_execucao',
    'service-orders',
    osMetadata(os),
  );
}

/** Proposta recusada ou não selecionada — alerta credenciado com contexto da OS. */
export async function notifyPropostaRecusadaCredenciado(
  source: OsNotifySource,
  credenciadoId: string,
  reason: string,
) {
  const os = buildOsNotifyContext(source);
  const when = whenLabel();
  const contextLine = osContextLine(os);

  let message = `Proposta recusada em ${when}. Motivo: ${truncate(reason, 120)}`;
  if (contextLine) message = `${contextLine}. ${message}`;

  await notifyCredenciadoUsers(
    credenciadoId,
    `Proposta recusada — ${os.os_number}`,
    message,
    'orcamento_reprovado',
    'service-orders',
    osMetadata(os),
  );
}

/** Outra proposta foi escolhida — aviso ao credenciado não selecionado. */
export async function notifyPropostaNaoSelecionada(
  source: OsNotifySource,
  credenciadoId: string,
) {
  const os = buildOsNotifyContext(source);
  const when = whenLabel();
  const contextLine = osContextLine(os);

  let message = `Outra proposta foi escolhida em ${when} para ${os.os_number}`;
  if (contextLine) message += ` — ${contextLine}`;

  await notifyCredenciadoUsers(
    credenciadoId,
    `Proposta não selecionada — ${os.os_number}`,
    message,
    'orcamento_reprovado',
    'service-orders',
    osMetadata(os),
  );
}
