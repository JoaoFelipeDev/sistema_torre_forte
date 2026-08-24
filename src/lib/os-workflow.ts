import { OsStatus, ServiceOrder } from '../types';
import { OS_STATUS_LABELS } from './utils';
import { computePaymentDueDate } from './credenciado-finance';
import { notifyClientUsers, notifyCredenciadoUsers, notifyGestores } from './notifications';

export interface OsNotifyContext {
  id: string;
  os_number: string;
  title: string;
  client_id: string;
  credenciado_id?: string | null;
}

/** OS faturada com vencimento de pagamento ao credenciado já passado. */
export function isOsOverdue(
  os: Pick<ServiceOrder, 'status' | 'payment_due_date' | 'invoiced_at' | 'invoice_submitted_at'>,
  paymentDays = 45,
): boolean {
  if (os.status !== 'faturada') return false;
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
const DB_MILESTONE_STATUSES: OsStatus[] = ['finalizada', 'faturada', 'paga'];

export async function notifyChamadoAberto(os: OsNotifyContext, openedBy: 'cliente' | 'gestor') {
  const prefix = openedBy === 'cliente' ? 'Cliente abriu chamado' : 'Nova OS criada';
  await notifyGestores(
    'Novo chamado',
    `${prefix}: ${os.os_number} — ${os.title}`,
    'os_aberta',
    'service-orders',
    { service_order_id: os.id, os_number: os.os_number }
  );
}

export async function notifyOsEncaminhada(os: OsNotifyContext, credenciadoNome?: string) {
  if (!os.credenciado_id) return;

  const credMsg = credenciadoNome ? ` para ${credenciadoNome}` : '';
  await Promise.all([
    notifyCredenciadoUsers(
      os.credenciado_id,
      'Solicitação encaminhada',
      `${os.os_number} — ${os.title}. Envie o diagnóstico e orçamento.`,
      'os_encaminhada',
      'service-orders',
      { service_order_id: os.id }
    ),
    notifyClientUsers(
      os.client_id,
      'Chamado encaminhado',
      `${os.os_number} foi encaminhado${credMsg} para análise.`,
      'os_atualizada',
      'service-orders',
      { service_order_id: os.id }
    ),
  ]);
}

export async function notifyOsStatusChange(
  os: OsNotifyContext,
  newStatus: OsStatus,
  options?: {
    notifyClient?: boolean;
    notifyGestor?: boolean;
    notifyCredenciado?: boolean;
    extra?: string;
  }
) {
  if (DB_MILESTONE_STATUSES.includes(newStatus)) {
    return;
  }

  const label = OS_STATUS_LABELS[newStatus] ?? newStatus;
  const msg = options?.extra
    ? `${os.os_number} — ${os.title}: ${options.extra}`
    : `${os.os_number} — ${os.title} agora está "${label}".`;

  const tasks: Promise<void>[] = [];

  if (options?.notifyClient !== false && CLIENT_NOTIFY_STATUSES.includes(newStatus)) {
    tasks.push(
      notifyClientUsers(
        os.client_id,
        `OS ${os.os_number} atualizada`,
        msg,
        'os_atualizada',
        'service-orders',
        { service_order_id: os.id, status: newStatus }
      )
    );
  }

  if (options?.notifyGestor) {
    tasks.push(
      notifyGestores(
        `OS ${os.os_number} — ${label}`,
        msg,
        'os_atualizada',
        'service-orders',
        { service_order_id: os.id, status: newStatus }
      )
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
        { service_order_id: os.id, status: newStatus }
      )
    );
  }

  await Promise.all(tasks);
}

export async function notifyOrcamentoEnviadoParaCliente(
  os: OsNotifyContext,
  valor: string,
  credenciadoNome?: string
) {
  const cred = credenciadoNome ? ` (${credenciadoNome})` : '';
  await notifyClientUsers(
    os.client_id,
    'Nova proposta recebida',
    `${os.os_number}: proposta de ${valor}${cred}. Compare as opções em Cotações.`,
    'orcamento_enviado',
    'budgets',
    { service_order_id: os.id }
  );
}

/** Fluxo 2: credenciado envia proposta → alerta gestor e cliente */
export async function notifyPropostaEnviada(
  os: OsNotifyContext,
  valor: string,
  credenciadoNome?: string
) {
  const cred = credenciadoNome ? ` — ${credenciadoNome}` : '';
  await Promise.all([
    notifyGestores(
      'Credenciado respondeu cotação',
      `${os.os_number}: proposta de ${valor}${cred}. Aguardando escolha do cliente.`,
      'orcamento_enviado',
      'budgets',
      { service_order_id: os.id }
    ),
    notifyOrcamentoEnviadoParaCliente(os, valor, credenciadoNome),
  ]);
}

/** Fluxo 3: cliente escolhe proposta → alerta gestor (credenciado será avisado pelo gestor) */
export async function notifyClienteEscolheuProposta(
  os: OsNotifyContext,
  valor: string,
  credenciadoNome?: string
) {
  const cred = credenciadoNome ? ` (${credenciadoNome})` : '';
  await notifyGestores(
    'Cliente escolheu proposta — liberar execução',
    `${os.os_number}: proposta de ${valor}${cred} escolhida. Defina o prazo e notifique o credenciado.`,
    'orcamento_aprovado',
    'service-orders',
    { service_order_id: os.id }
  );
}

/** Fluxo 3: gestor libera execução com prazo → alerta credenciado */
export async function notifyCredenciadoLiberacao(
  os: OsNotifyContext,
  prazoLabel: string,
  observacoes?: string
) {
  if (!os.credenciado_id) return;
  const extra = observacoes ? ` Observações: ${observacoes}` : '';
  await notifyCredenciadoUsers(
    os.credenciado_id,
    'Execução liberada',
    `${os.os_number} — ${os.title}. Prazo para execução: ${prazoLabel}.${extra}`,
    'orcamento_aprovado',
    'service-orders',
    { service_order_id: os.id }
  );
}
