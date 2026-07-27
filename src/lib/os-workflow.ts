import { OsStatus } from '../types';
import { OS_STATUS_LABELS } from './utils';
import { notifyClientUsers, notifyCredenciadoUsers, notifyGestores } from './notifications';

export interface OsNotifyContext {
  id: string;
  os_number: string;
  title: string;
  client_id: string;
  credenciado_id?: string | null;
}

const CLIENT_NOTIFY_STATUSES: OsStatus[] = [
  'em_analise',
  'aguardando_diagnostico',
  'aguardando_orcamento',
  'aguardando_aprovacao',
  'aprovada',
  'em_execucao',
  'finalizada',
  'faturada',
  'paga',
  'cancelada',
  'reprovada',
];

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
  options?: { notifyClient?: boolean; notifyGestor?: boolean; extra?: string }
) {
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

  await Promise.all(tasks);
}

export async function notifyOrcamentoEnviadoParaCliente(
  os: OsNotifyContext,
  valor: string
) {
  await notifyClientUsers(
    os.client_id,
    'Orçamento em análise',
    `${os.os_number}: orçamento de ${valor} enviado pelo credenciado. Aguardando aprovação do gestor.`,
    'orcamento_enviado',
    'service-orders',
    { service_order_id: os.id }
  );
}
