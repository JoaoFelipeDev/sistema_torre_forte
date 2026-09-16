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

/** Padrão da manutenção de cadastro: 1× no mês com serviço faturado. Não é assinatura. */
export const DEFAULT_CADASTRO_FEE = 169.99;

const BILLED_STATUSES = new Set(['faturada', 'aguardando_validacao_pagamento', 'paga']);

export function isBilledOsStatus(status: string | null | undefined): boolean {
  return Boolean(status && BILLED_STATUSES.has(status));
}

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatISODateBR(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function periodBounds(periodKey: string): { start: string; end: string } {
  const [year, month] = periodKey.split('-').map(Number);
  const start = new Date(year, month - 1, 1);
  return { start: toISODate(start), end: toISODate(lastDayOfMonth(start)) };
}

/**
 * Cadastro é cobrado 1× por mês com OS faturada/paga.
 * Sem movimento no mês: não cobra e não acumula no mês seguinte.
 */
export function cadastroForMonths(
  orders: Pick<ServiceOrder, 'invoiced_at' | 'invoice_submitted_at' | 'status'>[],
  cadastroFee: number,
): { months: string[]; total: number } {
  const months = new Set<string>();
  for (const o of orders) {
    if (!isBilledOsStatus(o.status)) continue;
    const key = monthKeyFromDate(o.invoiced_at ?? o.invoice_submitted_at);
    if (key) months.add(key);
  }
  const list = Array.from(months).sort();
  return { months: list, total: roundMoney(list.length * Math.max(0, cadastroFee)) };
}

export type MonthlySettlement = {
  periodKey: string;
  periodLabel: string;
  invoiceCode: string;
  parcel: number;
  startDate: string;
  endDate: string;
  paymentDue: string;
  osCount: number;
  osIds: string[];
  invoiceNumbers: string[];
  gross: number;
  feePct: number;
  fee: number;
  afterFee: number;
  withholdingPct: number;
  withholding: number;
  cadastro: number;
  net: number;
};

export type SettlementTotals = {
  gross: number;
  fee: number;
  afterFee: number;
  withholding: number;
  cadastro: number;
  net: number;
  discounts: number;
};

type SettlementOrder = Pick<
  ServiceOrder,
  'id' | 'approved_value' | 'status' | 'invoiced_at' | 'invoice_submitted_at' | 'invoice_number'
>;

/** Uma linha por competência — cadastro só entra se houve serviço naquele mês. */
export function buildMonthlySettlements(
  orders: SettlementOrder[],
  cred: Pick<
    Credenciado,
    'torre_fee_percent' | 'cadastro_fee' | 'tax_withholding_percent' | 'simples_nacional' | 'payment_days_after_close'
  >,
): MonthlySettlement[] {
  const byMonth = new Map<string, SettlementOrder[]>();
  for (const order of orders) {
    if (!isBilledOsStatus(order.status)) continue;
    const key = monthKeyFromDate(order.invoiced_at ?? order.invoice_submitted_at);
    if (!key) continue;
    const list = byMonth.get(key) ?? [];
    list.push(order);
    byMonth.set(key, list);
  }

  const feePct = cred.torre_fee_percent ?? 0;
  const simplesNacional = cred.simples_nacional === true;
  const withholdingPct = simplesNacional
    ? 0
    : (cred.tax_withholding_percent ?? DEFAULT_TAX_WITHHOLDING_PERCENT);
  const cadastroFee = Math.max(0, cred.cadastro_fee ?? 0);
  const paymentDays = cred.payment_days_after_close ?? 45;

  return Array.from(byMonth.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([periodKey, list]) => {
      const gross = roundMoney(list.reduce((sum, order) => sum + (order.approved_value ?? 0), 0));
      const fee = torreFeeAmount(gross, feePct);
      const afterFee = roundMoney(gross - fee);
      const withholding = taxWithholdingAmount(gross, withholdingPct, simplesNacional);
      const hasService = list.length > 0;
      const cadastro = hasService ? cadastroFee : 0;
      const net = roundMoney(afterFee - withholding - cadastro);
      const bounds = periodBounds(periodKey);
      const due = computePaymentDueDate(bounds.start, paymentDays);
      const [year, month] = periodKey.split('-');
      const invoiceNumbers = [...new Set(
        list.map((order) => order.invoice_number?.trim()).filter((value): value is string => Boolean(value)),
      )];

      return {
        periodKey,
        periodLabel: `${month}/${year}`,
        invoiceCode: `TF-${year}${month}`,
        parcel: 1,
        startDate: bounds.start,
        endDate: bounds.end,
        paymentDue: due ? toISODate(due) : bounds.end,
        osCount: list.length,
        osIds: list.map((order) => order.id),
        invoiceNumbers,
        gross,
        feePct,
        fee,
        afterFee,
        withholdingPct,
        withholding,
        cadastro,
        net,
      };
    });
}

export function sumSettlements(rows: MonthlySettlement[]): SettlementTotals {
  const gross = roundMoney(rows.reduce((sum, row) => sum + row.gross, 0));
  const fee = roundMoney(rows.reduce((sum, row) => sum + row.fee, 0));
  const afterFee = roundMoney(rows.reduce((sum, row) => sum + row.afterFee, 0));
  const withholding = roundMoney(rows.reduce((sum, row) => sum + row.withholding, 0));
  const cadastro = roundMoney(rows.reduce((sum, row) => sum + row.cadastro, 0));
  const net = roundMoney(rows.reduce((sum, row) => sum + row.net, 0));
  return {
    gross,
    fee,
    afterFee,
    withholding,
    cadastro,
    net,
    discounts: roundMoney(fee + withholding + cadastro),
  };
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
