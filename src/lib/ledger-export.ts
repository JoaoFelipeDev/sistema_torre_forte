import { supabase } from './supabase';
import type { ExportColumn, ExportSummaryItem } from './export';
import { FINANCIAL_TRANSACTION_LABELS } from './finance';
import type { FinancialTransaction } from '../types';
import { formatCurrency, formatDatetime } from './utils';

export interface LedgerExportRow {
  id: string;
  created_at: string;
  transaction_type: string;
  amount: number;
  balance_before: number;
  balance_after: number;
  os_number?: string;
  ne_number?: string;
  notes?: string;
}

export type LedgerTransaction = FinancialTransaction & {
  service_orders?: { os_number?: string } | null;
  commitment_notes?: { number?: string } | null;
};

export const LEDGER_EXPORT_COLUMNS: ExportColumn[] = [
  { key: 'data_hora', label: 'Data/Hora' },
  { key: 'tipo', label: 'Tipo' },
  { key: 'valor', label: 'Valor', currency: true },
  { key: 'saldo_antes', label: 'Saldo Antes', currency: true },
  { key: 'saldo_depois', label: 'Saldo Depois', currency: true },
  { key: 'os', label: 'OS' },
  { key: 'ne', label: 'NE' },
  { key: 'observacoes', label: 'Observações' },
];

export async function fetchContractLedger(
  contractId: string,
  dateFrom?: string,
  dateTo?: string,
): Promise<LedgerTransaction[]> {
  let query = supabase
    .from('financial_transactions')
    .select('*, service_orders(os_number), commitment_notes(number)')
    .eq('contract_id', contractId)
    .order('created_at', { ascending: true });

  if (dateFrom) {
    query = query.gte('created_at', `${dateFrom}T00:00:00`);
  }
  if (dateTo) {
    query = query.lte('created_at', `${dateTo}T23:59:59.999`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as LedgerTransaction[];
}

export function mapLedgerToExportRows(transactions: LedgerTransaction[]): Record<string, unknown>[] {
  return transactions.map((tx) => ({
    data_hora: formatDatetime(tx.created_at),
    tipo: FINANCIAL_TRANSACTION_LABELS[tx.transaction_type] ?? tx.transaction_type,
    valor: tx.amount,
    saldo_antes: tx.balance_before,
    saldo_depois: tx.balance_after,
    os: tx.service_orders?.os_number ?? '-',
    ne: tx.commitment_notes?.number ?? '-',
    observacoes: tx.notes ?? '-',
  }));
}

export function buildLedgerExportSummary(
  transactions: LedgerTransaction[],
  contractNumber: string,
): ExportSummaryItem[] {
  const totalMovimentado = transactions.reduce((sum, tx) => sum + Math.abs(tx.amount), 0);
  const last = transactions[transactions.length - 1];
  return [
    { label: 'Contrato', value: contractNumber },
    { label: 'Movimentações', value: String(transactions.length) },
    { label: 'Volume', value: formatCurrency(totalMovimentado) },
    { label: 'Saldo final', value: last ? formatCurrency(last.balance_after) : formatCurrency(0) },
  ];
}

export function buildLedgerExportFilters(
  contractNumber: string,
  clientName?: string,
  dateFrom?: string,
  dateTo?: string,
): Record<string, string> {
  const filters: Record<string, string> = { Contrato: contractNumber };
  if (clientName) filters.Cliente = clientName;
  if (dateFrom) filters['De'] = dateFrom.split('-').reverse().join('/');
  if (dateTo) filters['Até'] = dateTo.split('-').reverse().join('/');
  return filters;
}
