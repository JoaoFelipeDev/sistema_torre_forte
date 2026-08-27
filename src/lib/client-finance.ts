import type { OsStatus } from '../types';

export type ClientOsBucket =
  | 'em_aberto'
  | 'aguardando_validacao'
  | 'aguardando_nf'
  | 'faturadas'
  | 'pagamento_enviado'
  | 'pagas';

const CLOSED_STATUSES: OsStatus[] = ['cancelada', 'reprovada'];

export type ClientFinanceOrder = {
  status: OsStatus;
  client_service_confirmed_at?: string | null;
  invoice_submitted_at?: string | null;
};

/** Cliente validou o serviço e aguarda NF do credenciado. */
export function isAwaitingCredenciadoInvoice(order: ClientFinanceOrder): boolean {
  return (
    order.status === 'finalizada'
    && !!order.client_service_confirmed_at
    && !order.invoice_submitted_at
  );
}

export function classifyClientOsBucket(order: ClientFinanceOrder): ClientOsBucket | null {
  const { status } = order;
  if (CLOSED_STATUSES.includes(status)) return null;
  if (status === 'paga') return 'pagas';
  if (status === 'aguardando_validacao_pagamento') return 'pagamento_enviado';
  if (status === 'faturada') return 'faturadas';
  if (status === 'aguardando_confirmacao_cliente') return 'aguardando_validacao';
  if (isAwaitingCredenciadoInvoice(order)) return 'aguardando_nf';
  return 'em_aberto';
}

export const CLIENT_OS_BUCKETS: {
  key: ClientOsBucket;
  label: string;
  subtitle: string;
  shortLabel: string;
}[] = [
  { key: 'em_aberto', label: 'Em aberto', subtitle: 'Pendentes', shortLabel: 'OS em aberto' },
  {
    key: 'aguardando_validacao',
    label: 'Aguardando validação',
    subtitle: 'Confirme o serviço',
    shortLabel: 'Aguard. validação',
  },
  {
    key: 'aguardando_nf',
    label: 'Aguardando nota fiscal',
    subtitle: 'Credenciado envia NF',
    shortLabel: 'Aguard. nota fiscal',
  },
  { key: 'faturadas', label: 'Faturadas', subtitle: 'Pague agora', shortLabel: 'OS a pagar' },
  {
    key: 'pagamento_enviado',
    label: 'Pagamento enviado',
    subtitle: 'Aguardando gestor',
    shortLabel: 'Pgto em validação',
  },
  { key: 'pagas', label: 'Pagas', subtitle: 'Já quitadas', shortLabel: 'OS pagas' },
];

export function filterOrdersByClientBucket<T extends ClientFinanceOrder>(
  orders: T[],
  bucket: ClientOsBucket,
): T[] {
  return orders.filter((o) => classifyClientOsBucket(o) === bucket);
}

export function sumApprovedValue<T extends { approved_value?: number | null }>(orders: T[]): number {
  return orders.reduce((sum, o) => sum + (o.approved_value ?? 0), 0);
}
