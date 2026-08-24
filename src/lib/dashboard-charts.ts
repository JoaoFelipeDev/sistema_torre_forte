import { OS_STATUS_LABELS } from './utils';
import type { TrendPoint } from '../components/dashboard/OsTrendChart';

export const OPEN_STATUSES = [
  'aberta', 'em_analise', 'aguardando_diagnostico', 'aguardando_orcamento',
  'aguardando_aprovacao', 'aguardando_liberacao', 'aprovada', 'em_execucao',
];

export const DONE_STATUSES = ['finalizada', 'faturada', 'paga'];
export const INVOICED_STATUSES = ['faturada', 'paga'];

export const STATUS_CHART_COLORS: Record<string, string> = {
  aberta: '#91AF00',
  em_analise: '#D4D4D4',
  aguardando_diagnostico: '#9CA3AF',
  aguardando_orcamento: '#6B7280',
  aguardando_aprovacao: '#A3C218',
  aguardando_liberacao: '#F07122',
  aprovada: '#91AF00',
  em_execucao: '#A262F1',
  aguardando_confirmacao_cliente: '#F59E0B',
  finalizada: '#91AF00',
  faturada: '#A262F1',
  paga: '#6B7280',
  cancelada: '#e64343',
  reprovada: '#c23b3b',
  pendente: '#F07122',
  aprovado: '#91AF00',
  reprovado: '#e64343',
  ajuste_solicitado: '#A262F1',
};

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export interface OsChartRow {
  status: string;
  created_at: string;
  opened_at?: string | null;
  finished_at?: string | null;
  approved_value?: number | null;
}

export function buildOsTrendData(orders: OsChartRow[]): TrendPoint[] {
  const now = new Date();
  const months: TrendPoint[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = `${MONTH_LABELS[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`;
    const inMonth = orders.filter((o) => {
      const cd = new Date(o.created_at);
      return cd.getFullYear() === d.getFullYear() && cd.getMonth() === d.getMonth();
    });
    const concluidas = inMonth.filter((o) => DONE_STATUSES.includes(o.status)).length;
    months.push({
      month: label,
      total: inMonth.length,
      concluidas,
      taxa: inMonth.length > 0 ? Math.round((concluidas / inMonth.length) * 100) : 0,
    });
  }
  return months;
}

export function buildStatusDonut(orders: { status: string }[], limit = 6) {
  const groups: Record<string, number> = {};
  orders.forEach((o) => { groups[o.status] = (groups[o.status] ?? 0) + 1; });
  return Object.entries(groups)
    .map(([status, value]) => ({
      label: OS_STATUS_LABELS[status] ?? status,
      value,
      color: STATUS_CHART_COLORS[status] ?? '#727880',
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

export function buildLabeledDonut(
  items: { status: string }[],
  labels: Record<string, string>,
  limit = 6,
) {
  const groups: Record<string, number> = {};
  items.forEach((o) => { groups[o.status] = (groups[o.status] ?? 0) + 1; });
  return Object.entries(groups)
    .map(([status, value]) => ({
      label: labels[status] ?? status,
      value,
      color: STATUS_CHART_COLORS[status] ?? '#727880',
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

export function buildFleetDonut(fleet: {
  vehicles: number;
  vessels: number;
  machines: number;
  aircraft: number;
}) {
  return [
    { label: 'Veículos', value: fleet.vehicles, color: '#91AF00' },
    { label: 'Embarcações', value: fleet.vessels, color: '#F07122' },
    { label: 'Máquinas', value: fleet.machines, color: '#A262F1' },
    { label: 'Aeronaves', value: fleet.aircraft, color: '#D4D4D4' },
  ];
}

export function completionPercent(orders: { status: string }[]) {
  if (orders.length === 0) return 0;
  return Math.round(
    (orders.filter((o) => DONE_STATUSES.includes(o.status)).length / orders.length) * 100,
  );
}

export function computeLeadOrCompletion(orders: OsChartRow[]) {
  const finishedWithDates = orders.filter((o) => o.finished_at && (o.opened_at || o.created_at));
  if (finishedWithDates.length >= 3) {
    const totalDays = finishedWithDates.reduce((s, o) => {
      const start = new Date(o.opened_at ?? o.created_at).getTime();
      const end = new Date(o.finished_at!).getTime();
      return s + (end - start) / (1000 * 60 * 60 * 24);
    }, 0);
    return {
      value: totalDays / finishedWithDates.length,
      format: 'number' as const,
      label: 'Lead Time Médio (dias)',
      suffix: 'dias',
    };
  }
  return {
    value: orders.length > 0
      ? (orders.filter((o) => DONE_STATUSES.includes(o.status)).length / orders.length) * 100
      : 0,
    format: 'percent' as const,
    label: 'Taxa de Conclusão',
    suffix: undefined as string | undefined,
  };
}
