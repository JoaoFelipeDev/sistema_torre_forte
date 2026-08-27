import type { OsStatus } from '../types';

export type ClientOsBucket = 'em_aberto' | 'finalizadas' | 'faturadas' | 'pagas';

const CLOSED_STATUSES: OsStatus[] = ['cancelada', 'reprovada'];

export function classifyClientOsBucket(status: OsStatus): ClientOsBucket | null {
  if (CLOSED_STATUSES.includes(status)) return null;
  if (status === 'finalizada') return 'finalizadas';
  if (status === 'faturada') return 'faturadas';
  if (status === 'paga') return 'pagas';
  return 'em_aberto';
}

export const CLIENT_OS_BUCKETS: {
  key: ClientOsBucket;
  label: string;
  subtitle: string;
  shortLabel: string;
}[] = [
  { key: 'em_aberto', label: 'Em aberto', subtitle: 'Pendentes', shortLabel: 'OS em aberto' },
  { key: 'finalizadas', label: 'Finalizadas', subtitle: 'Aguardando NF', shortLabel: 'OS finalizadas' },
  { key: 'faturadas', label: 'Faturadas', subtitle: 'Aguardando pgto', shortLabel: 'OS faturadas' },
  { key: 'pagas', label: 'Pagas', subtitle: 'Já quitadas', shortLabel: 'OS pagas' },
];

export function filterOrdersByClientBucket<T extends { status: OsStatus }>(
  orders: T[],
  bucket: ClientOsBucket,
): T[] {
  return orders.filter((o) => classifyClientOsBucket(o.status) === bucket);
}

export function sumApprovedValue<T extends { approved_value?: number | null }>(orders: T[]): number {
  return orders.reduce((sum, o) => sum + (o.approved_value ?? 0), 0);
}
