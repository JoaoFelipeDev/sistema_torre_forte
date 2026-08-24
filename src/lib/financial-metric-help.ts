import { ContractFinancialSnapshot } from '../types';
import { formatCurrency } from './utils';

export type FinancialMetricId =
  | 'contratado'
  | 'saldo_contratual'
  | 'empenhado'
  | 'executado'
  | 'faturado'
  | 'pago';

export type FinancialMetricVariant = 'gestor' | 'full';

export interface FinancialMetricDefinition {
  id: FinancialMetricId;
  label: string;
  tooltip: string;
  modalTitle: string;
  modalIntro: string;
  getFormula: (data: ContractFinancialSnapshot) => string;
  getValue: (data: ContractFinancialSnapshot) => number;
  getSubtitle?: (data: ContractFinancialSnapshot) => string | undefined;
}

function pctOfTotal(value: number, total: number): string {
  if (total <= 0) return '0,0%';
  return `${Math.min(100, (Math.abs(value) / total) * 100).toFixed(1)}%`;
}

const METRIC_CONTRATADO: FinancialMetricDefinition = {
  id: 'contratado',
  label: 'Contratado',
  tooltip: 'Valor total do contrato — teto máximo para serviços neste período.',
  modalTitle: 'Valor contratado',
  modalIntro: 'Montante definido no cadastro do contrato.',
  getFormula: (data) => `Valor cadastrado = ${formatCurrency(data.total)}`,
  getValue: (data) => data.total,
  getSubtitle: () => 'Teto do contrato',
};

const METRIC_SALDO: FinancialMetricDefinition = {
  id: 'saldo_contratual',
  label: 'Saldo Disponível',
  tooltip: 'Quanto ainda resta do contrato (contratado − utilizado).',
  modalTitle: 'Saldo disponível',
  modalIntro: 'Diminui conforme serviços são concluídos. Calculado a partir das OS, não duplica valores.',
  getFormula: (data) =>
    `${formatCurrency(data.total)} − ${formatCurrency(data.executed)} = ${formatCurrency(data.contractRemaining)}`,
  getValue: (data) => data.contractRemaining,
  getSubtitle: (data) => `${pctOfTotal(data.contractRemaining, data.total)} livre`,
};

const METRIC_EMPENHADO: FinancialMetricDefinition = {
  id: 'empenhado',
  label: 'Empenhado (NE)',
  tooltip: 'Soma das Notas de Empenho cadastradas no contrato. Não muda ao aprovar orçamentos.',
  modalTitle: 'Valor empenhado',
  modalIntro:
    'Vem exclusivamente das Notas de Empenho (NE) registradas pelo gestor. Aprovar orçamento de OS não altera este valor.',
  getFormula: (data) => `Soma das NEs do contrato = ${formatCurrency(data.committed)}`,
  getValue: (data) => data.committed,
  getSubtitle: (data) => {
    if (data.committed <= 0) return 'Cadastre a NE na aba Empenhos';
    if (data.committed > data.total) {
      return `NE acima do contrato em ${formatCurrency(data.committed - data.total)}`;
    }
    return `${pctOfTotal(data.committed, data.total)} do contratado`;
  },
};

const METRIC_UTILIZADO: FinancialMetricDefinition = {
  id: 'executado',
  label: 'Utilizado',
  tooltip: 'Soma dos valores aprovados das OS concluídas — mesmo valor de cada chamado.',
  modalTitle: 'Valor utilizado',
  modalIntro:
    'Cada OS concluída (finalizada, faturada ou paga) conta uma vez, pelo valor aprovado. Deve bater com o valor exibido na OS.',
  getFormula: (data) =>
    `Soma dos valores aprovados das OS concluídas = ${formatCurrency(data.executed)}`,
  getValue: (data) => data.executed,
  getSubtitle: (data) => `${pctOfTotal(data.executed, data.total)} do contratado`,
};

const METRIC_FATURADO: FinancialMetricDefinition = {
  id: 'faturado',
  label: 'Faturado',
  tooltip: 'OS com nota fiscal enviada pelo credenciado.',
  modalTitle: 'Valor faturado',
  modalIntro: 'Soma dos valores aprovados das OS com NF enviada (status Faturada ou Paga).',
  getFormula: (data) =>
    `Soma das OS faturadas ou pagas = ${formatCurrency(data.invoiced)}`,
  getValue: (data) => data.invoiced,
  getSubtitle: (data) => `${pctOfTotal(data.invoiced, data.total)} do contratado`,
};

const METRIC_PAGO: FinancialMetricDefinition = {
  id: 'pago',
  label: 'Pago',
  tooltip: 'Valor já quitado ao credenciado.',
  modalTitle: 'Valor pago',
  modalIntro: 'Soma dos valores aprovados das OS com pagamento registrado.',
  getFormula: (data) => `Soma das OS pagas = ${formatCurrency(data.paid)}`,
  getValue: (data) => data.paid,
  getSubtitle: (data) => `${pctOfTotal(data.paid, data.total)} do contratado`,
};

/** Visão simplificada do gestor — 4 métricas essenciais */
export const GESTOR_METRIC_DEFINITIONS: FinancialMetricDefinition[] = [
  METRIC_CONTRATADO,
  METRIC_EMPENHADO,
  METRIC_UTILIZADO,
  METRIC_SALDO,
];

/** Visão completa (relatórios / detalhe avançado) */
export const FULL_METRIC_DEFINITIONS: FinancialMetricDefinition[] = [
  METRIC_CONTRATADO,
  METRIC_SALDO,
  METRIC_EMPENHADO,
  METRIC_UTILIZADO,
  METRIC_FATURADO,
  METRIC_PAGO,
];

export function getMetricsForVariant(variant: FinancialMetricVariant): FinancialMetricDefinition[] {
  return variant === 'full' ? FULL_METRIC_DEFINITIONS : GESTOR_METRIC_DEFINITIONS;
}

export function getFinancialMetricDefinition(id: FinancialMetricId): FinancialMetricDefinition {
  const def = FULL_METRIC_DEFINITIONS.find((m) => m.id === id);
  if (!def) throw new Error(`Métrica financeira desconhecida: ${id}`);
  return def;
}
