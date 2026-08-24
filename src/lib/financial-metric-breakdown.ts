import { supabase } from './supabase';
import { FinancialMetricId } from './financial-metric-help';
import { formatCurrency, formatDate, OS_STATUS_LABELS } from './utils';

export interface FinancialBreakdownLine {
  id: string;
  label: string;
  sublabel?: string;
  amount: number;
  date?: string;
}

export interface FinancialMetricBreakdown {
  metricId: FinancialMetricId;
  lines: FinancialBreakdownLine[];
  emptyMessage: string;
}

const EXECUTED_STATUSES = ['finalizada', 'faturada', 'paga'] as const;
const INVOICED_STATUSES = ['faturada', 'paga'] as const;

interface OsRow {
  id: string;
  os_number: string;
  title: string;
  status: string;
  approved_value: number | null;
  finished_at: string | null;
  invoiced_at: string | null;
  paid_at: string | null;
}

function osLine(os: OsRow, amount: number, date?: string | null): FinancialBreakdownLine {
  return {
    id: os.id,
    label: `${os.os_number} — ${os.title}`,
    sublabel: OS_STATUS_LABELS[os.status] ?? os.status,
    amount,
    date: date ?? undefined,
  };
}

export async function fetchFinancialMetricBreakdown(
  contractId: string,
  metricId: FinancialMetricId,
): Promise<FinancialMetricBreakdown> {
  if (metricId === 'contratado' || metricId === 'saldo_contratual') {
    return {
      metricId,
      lines: [],
      emptyMessage: 'Este valor é calculado a partir dos totais do contrato, sem itens individuais.',
    };
  }

  if (metricId === 'empenhado') {
    const { data: notes } = await supabase
      .from('commitment_notes')
      .select('id, number, type, total_value, issue_date')
      .eq('contract_id', contractId)
      .order('issue_date', { ascending: false });

    const lines = (notes ?? []).map((note) => ({
      id: note.id,
      label: `NE ${note.number} (${note.type})`,
      sublabel: 'Nota de empenho',
      amount: Number(note.total_value),
      date: note.issue_date,
    }));

    return {
      metricId,
      lines,
      emptyMessage: 'Nenhuma Nota de Empenho cadastrada. O empenho é definido na aba Empenhos do contrato.',
    };
  }

  const { data: orders } = await supabase
    .from('service_orders')
    .select('id, os_number, title, status, approved_value, finished_at, invoiced_at, paid_at')
    .eq('contract_id', contractId)
    .order('updated_at', { ascending: false });

  const osList = (orders ?? []) as OsRow[];

  if (metricId === 'executado') {
    const lines = osList
      .filter((o) => EXECUTED_STATUSES.includes(o.status as (typeof EXECUTED_STATUSES)[number]))
      .map((o) => osLine(o, o.approved_value ?? 0, o.finished_at));
    return {
      metricId,
      lines,
      emptyMessage: 'Nenhuma OS finalizada ainda. O valor executado aumenta quando o serviço é concluído e confirmado.',
    };
  }

  if (metricId === 'faturado') {
    const lines = osList
      .filter((o) => INVOICED_STATUSES.includes(o.status as (typeof INVOICED_STATUSES)[number]))
      .map((o) => osLine(o, o.approved_value ?? 0, o.invoiced_at));
    return {
      metricId,
      lines,
      emptyMessage: 'Nenhuma OS faturada ainda. O credenciado precisa enviar a NF após a finalização.',
    };
  }

  if (metricId === 'pago') {
    const lines = osList
      .filter((o) => o.status === 'paga')
      .map((o) => osLine(o, o.approved_value ?? 0, o.paid_at));
    return {
      metricId,
      lines,
      emptyMessage: 'Nenhum pagamento registrado ainda.',
    };
  }

  return { metricId, lines: [], emptyMessage: 'Sem detalhamento disponível.' };
}

export function formatBreakdownTotal(lines: FinancialBreakdownLine[]): number {
  return lines.reduce((sum, line) => sum + line.amount, 0);
}

export function formatBreakdownDate(iso?: string): string {
  if (!iso) return '—';
  return formatDate(iso);
}

export function formatBreakdownAmount(amount: number): string {
  const prefix = amount < 0 ? '−' : '+';
  return `${prefix} ${formatCurrency(Math.abs(amount))}`;
}
