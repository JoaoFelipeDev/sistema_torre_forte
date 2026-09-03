import { Credenciado, ServiceOrder } from '../types';
import {
  type ClientFinanceOrder,
  type ClientOsBucket,
  classifyClientOsBucket,
  filterOrdersByClientBucket,
} from './client-finance';

export type CredenciadoOsBucket = ClientOsBucket;

export const CREDENCIADO_OS_BUCKETS: {
  key: CredenciadoOsBucket;
  label: string;
  subtitle: string;
  shortLabel: string;
}[] = [
  { key: 'em_aberto', label: 'Em andamento', subtitle: 'Em execução', shortLabel: 'OS em andamento' },
  {
    key: 'aguardando_validacao',
    label: 'Aguardando cliente',
    subtitle: 'Confirme o serviço',
    shortLabel: 'Aguard. cliente',
  },
  {
    key: 'aguardando_nf',
    label: 'A faturar',
    subtitle: 'Envie a NF',
    shortLabel: 'A faturar',
  },
  { key: 'faturadas', label: 'A receber', subtitle: 'Aguardando pagamento', shortLabel: 'A receber' },
  {
    key: 'pagamento_enviado',
    label: 'Pagamento enviado',
    subtitle: 'Aguardando gestor',
    shortLabel: 'Pgto em validação',
  },
  { key: 'pagas', label: 'Recebidas', subtitle: 'Já quitadas', shortLabel: 'OS recebidas' },
];

export function filterOrdersByCredenciadoBucket<T extends ClientFinanceOrder>(
  orders: T[],
  bucket: CredenciadoOsBucket,
): T[] {
  return filterOrdersByClientBucket(orders, bucket);
}

export { classifyClientOsBucket as classifyCredenciadoOsBucket };

export const PAYMENT_DAYS_OPTIONS = [15, 30, 45, 60] as const;
export type PaymentDaysAfterClose = (typeof PAYMENT_DAYS_OPTIONS)[number];

export function lastDayOfMonth(from: Date): Date {
  return new Date(from.getFullYear(), from.getMonth() + 1, 0);
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function computePaymentDueDate(
  invoicedAt: string | Date | null | undefined,
  paymentDays: number = 45,
): Date | null {
  if (!invoicedAt) return null;
  const from = typeof invoicedAt === 'string' ? new Date(invoicedAt) : invoicedAt;
  if (Number.isNaN(from.getTime())) return null;
  return addDays(lastDayOfMonth(from), paymentDays);
}

export const DEFAULT_TAX_WITHHOLDING_PERCENT = 6.15;

export function torreFeeAmount(gross: number, percent: number): number {
  return roundMoney(gross * (Math.min(35, Math.max(0, percent)) / 100));
}

export function taxWithholdingAmount(
  gross: number,
  percent: number,
  simplesNacional: boolean,
): number {
  if (simplesNacional) return 0;
  return roundMoney(gross * (Math.min(100, Math.max(0, percent)) / 100));
}

export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function lineItemGross(item: {
  item_type: string;
  quantity: number;
  unit_price: number;
  labor_minutes?: number | null;
  hourly_rate?: number | null;
}): number {
  return item.quantity * item.unit_price;
}

export function lineItemNet(item: {
  item_type: string;
  quantity: number;
  unit_price: number;
  discount_percent?: number | null;
  labor_minutes?: number | null;
  hourly_rate?: number | null;
}): number {
  const gross = lineItemGross(item);
  const disc = Math.min(100, Math.max(0, item.discount_percent ?? 0));
  return roundMoney(gross * (1 - disc / 100));
}

export function contractualNet(gross: number, percent: number): number {
  return roundMoney(gross * (1 - Math.min(100, Math.max(0, percent)) / 100));
}

export function budgetNetTotal(b: { total_value: number; contractual_discount_percent?: number | null }) {
  return contractualNet(b.total_value, b.contractual_discount_percent ?? 0);
}

export function monthKeyFromDate(from: string | Date | null | undefined): string | null {
  if (!from) return null;
  const d = typeof from === 'string' ? new Date(from) : from;
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function osLineFinance(
  gross: number,
  feePercent: number,
  withholdingPercent: number = 0,
  simplesNacional: boolean = false,
) {
  const fee = torreFeeAmount(gross, feePercent);
  const withholding = taxWithholdingAmount(gross, withholdingPercent, simplesNacional);
  return {
    gross,
    fee,
    withholding,
    withholdingPercent: simplesNacional ? 0 : Math.min(100, Math.max(0, withholdingPercent)),
    simplesNacional,
    net: roundMoney(gross - fee - withholding),
  };
}

/** Cadastro é cobrado uma vez por mês com movimento (OS faturada/paga). */
export function cadastroForMonths(
  orders: Pick<ServiceOrder, 'invoiced_at' | 'invoice_submitted_at' | 'status'>[],
  cadastroFee: number,
): { months: string[]; total: number } {
  const months = new Set<string>();
  for (const o of orders) {
    if (
      o.status !== 'faturada'
      && o.status !== 'aguardando_validacao_pagamento'
      && o.status !== 'paga'
    ) {
      continue;
    }
    const key = monthKeyFromDate(o.invoiced_at ?? o.invoice_submitted_at);
    if (key) months.add(key);
  }
  const list = Array.from(months).sort();
  return { months: list, total: roundMoney(list.length * Math.max(0, cadastroFee)) };
}

export function statementForOrders(
  orders: Pick<ServiceOrder, 'approved_value' | 'status' | 'invoiced_at' | 'invoice_submitted_at'>[],
  cred: Pick<Credenciado, 'torre_fee_percent' | 'cadastro_fee' | 'tax_withholding_percent' | 'simples_nacional'>,
) {
  const gross = orders.reduce((s, o) => s + (o.approved_value ?? 0), 0);
  const feePct = cred.torre_fee_percent ?? 0;
  const fee = torreFeeAmount(gross, feePct);
  const simplesNacional = cred.simples_nacional === true;
  const withholdingPct = simplesNacional
    ? 0
    : (cred.tax_withholding_percent ?? DEFAULT_TAX_WITHHOLDING_PERCENT);
  const withholding = taxWithholdingAmount(gross, withholdingPct, simplesNacional);
  const cadastroInfo = cadastroForMonths(orders, cred.cadastro_fee ?? 0);
  const net = roundMoney(gross - fee - withholding - cadastroInfo.total);
  return {
    gross,
    feePct,
    fee,
    withholding,
    withholdingPct,
    simplesNacional,
    cadastro: cadastroInfo.total,
    cadastroMonths: cadastroInfo.months,
    net,
    hasMovement: orders.length > 0,
  };
}

type BudgetLine = {
  item_type: string;
  quantity: number;
  unit_price: number;
  discount_percent?: number | null;
  labor_minutes?: number | null;
  hourly_rate?: number | null;
};

export function summarizeBudgetItems(items: BudgetLine[], contractualDiscountPercent = 0) {
  const byType = (t: string) => items.filter((i) => i.item_type === t);
  const sumGross = (rows: BudgetLine[]) => roundMoney(rows.reduce((s, i) => s + lineItemGross(i), 0));
  const sumNet = (rows: BudgetLine[]) => roundMoney(rows.reduce((s, i) => s + lineItemNet(i), 0));

  const partsGross = sumGross(byType('peca'));
  const partsNet = sumNet(byType('peca'));
  const servicesGross = sumGross(byType('servico'));
  const servicesNet = sumNet(byType('servico'));
  const laborGross = sumGross(byType('mao_de_obra'));
  const laborNet = sumNet(byType('mao_de_obra'));
  const subtotal = roundMoney(partsNet + servicesNet + laborNet);
  const net = contractualNet(subtotal, contractualDiscountPercent);

  return {
    partsGross,
    partsDiscount: roundMoney(partsGross - partsNet),
    partsNet,
    servicesGross,
    servicesDiscount: roundMoney(servicesGross - servicesNet),
    servicesNet,
    laborGross,
    laborDiscount: roundMoney(laborGross - laborNet),
    laborNet,
    subtotal,
    contractualDiscountPercent,
    contractualDiscount: roundMoney(subtotal - net),
    net,
  };
}
