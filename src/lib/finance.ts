import { Contract, ContractFinancialSnapshot } from '../types';
import type { OsStatus } from '../types';

/**
 * OS com proposta já escolhida que ainda não viraram gasto (finalizada+).
 * Reservam saldo do pool de aprovação até a confirmação/finalização.
 */
export const PENDING_EXECUTION_STATUSES: OsStatus[] = [
  'aguardando_liberacao',
  'aprovada',
  'em_execucao',
  'aguardando_confirmacao_cliente',
];

export function sumPendingApprovedValue(
  orders: readonly { id?: string; status: OsStatus; approved_value?: number | null }[],
  excludeOsId?: string | null,
): number {
  return orders.reduce((sum, order) => {
    if (!PENDING_EXECUTION_STATUSES.includes(order.status)) return sum;
    if (excludeOsId && order.id === excludeOsId) return sum;
    const value = order.approved_value ?? 0;
    return value > 0 ? sum + value : sum;
  }, 0);
}

/** Espelha a regra de approve_budget: pool de NE quando houver empenho; senão teto contratual. */
export function getApprovalBalance(
  contract: Pick<Contract, 'total_value' | 'committed_value' | 'executed_value'>,
  pendingReserved = 0,
): { executionPool: number; contractHeadroom: number; availableForApproval: number } {
  const total = contract.total_value ?? 0;
  const committed = contract.committed_value ?? 0;
  const executed = contract.executed_value ?? 0;

  const executionPool = Math.max(0, committed - executed - pendingReserved);
  const contractHeadroom = Math.max(0, total - executed - pendingReserved);
  const availableForApproval = committed > 0 ? executionPool : contractHeadroom;

  return { executionPool, contractHeadroom, availableForApproval };
}

export function resolveQuoteDiscounts(
  contract?: {
    parts_discount_percent?: number | null;
    services_discount_percent?: number | null;
    contractual_discount_percent?: number | null;
  } | null,
  credenciado?: {
    parts_discount_percent?: number | null;
    services_discount_percent?: number | null;
  } | null,
): { parts: number; services: number; source: 'contract' | 'credenciado' } {
  const contractParts = contract?.parts_discount_percent ?? 0;
  const contractServices = contract?.services_discount_percent ?? 0;
  if (contractParts > 0 || contractServices > 0) {
    return { parts: contractParts, services: contractServices, source: 'contract' };
  }

  const legacy = contract?.contractual_discount_percent ?? 0;
  if (legacy > 0) {
    return { parts: legacy, services: legacy, source: 'contract' };
  }

  return {
    parts: credenciado?.parts_discount_percent ?? 0,
    services: credenciado?.services_discount_percent ?? 0,
    source: 'credenciado',
  };
}

/** Fonte única de verdade para cálculos financeiros contratuais */
export function getContractFinancials(contract: Pick<
  Contract,
  'total_value' | 'committed_value' | 'executed_value' | 'invoiced_value' | 'paid_value' | 'available_balance'
>): ContractFinancialSnapshot {
  const total = contract.total_value ?? 0;
  const committed = contract.committed_value ?? 0;
  const executed = contract.executed_value ?? 0;
  const invoiced = contract.invoiced_value ?? 0;
  const paid = contract.paid_value ?? 0;

  /** Saldo para execução de serviços (empenhado − executado). */
  const executionBalance = committed - executed;
  /** Saldo remanescente do contrato (contratado − executado). */
  const contractRemaining = total - executed;

  const availableBalance = contract.available_balance ?? executionBalance;

  const pctCommitted = total > 0 ? Math.min(100, (committed / total) * 100) : 0;
  const pctExecuted = committed > 0 ? Math.min(100, (executed / committed) * 100) : 0;
  const pctContractUsed = total > 0 ? Math.min(100, (executed / total) * 100) : 0;

  return {
    total,
    committed,
    executed,
    invoiced,
    paid,
    availableBalance,
    executionBalance,
    contractRemaining,
    pctCommitted,
    pctExecuted,
    pctContractUsed,
  };
}

export function aggregateContractFinancials(contracts: Contract[]): ContractFinancialSnapshot {
  const agg = contracts.reduce<ContractFinancialSnapshot>(
    (acc, c) => {
      const f = getContractFinancials(c);
      return {
        total: acc.total + f.total,
        committed: acc.committed + f.committed,
        executed: acc.executed + f.executed,
        invoiced: acc.invoiced + f.invoiced,
        paid: acc.paid + f.paid,
        availableBalance: acc.availableBalance + f.executionBalance,
        executionBalance: acc.executionBalance + f.executionBalance,
        contractRemaining: acc.contractRemaining + f.contractRemaining,
        pctCommitted: 0,
        pctExecuted: 0,
        pctContractUsed: 0,
      };
    },
    {
      total: 0,
      committed: 0,
      executed: 0,
      invoiced: 0,
      paid: 0,
      availableBalance: 0,
      executionBalance: 0,
      contractRemaining: 0,
      pctCommitted: 0,
      pctExecuted: 0,
      pctContractUsed: 0,
    },
  );
  return {
    ...agg,
    pctCommitted: agg.total > 0 ? Math.min(100, (agg.committed / agg.total) * 100) : 0,
    pctExecuted: agg.committed > 0 ? Math.min(100, (agg.executed / agg.committed) * 100) : 0,
    pctContractUsed: agg.total > 0 ? Math.min(100, (agg.executed / agg.total) * 100) : 0,
  };
}

export const FINANCIAL_TRANSACTION_LABELS: Record<string, string> = {
  empenho: 'Empenho',
  estorno_empenho: 'Estorno de empenho',
  execucao: 'Execução',
  faturamento: 'Faturamento',
  pagamento: 'Pagamento',
  cancelamento: 'Cancelamento',
};

export const FINANCIAL_TRANSACTION_COLORS: Record<string, string> = {
  empenho: 'text-brass-500 border-brass-500/30 bg-brass-500/10',
  estorno_empenho: 'text-signal-red-600 border-signal-red-600/30 bg-signal-red-600/10',
  execucao: 'text-steel-600 border-steel-600/30 bg-steel-600/10',
  faturamento: 'text-steel-600 border-steel-600/30 bg-steel-600/10',
  pagamento: 'text-signal-green-600 border-signal-green-600/30 bg-signal-green-600/10',
  cancelamento: 'text-signal-red-600 border-signal-red-600/30 bg-signal-red-600/10',
};

export const ALERT_THRESHOLD = Number(import.meta.env.VITE_CONTRACT_ALERT_THRESHOLD) || 85;
/** Limiar espelhado no trigger DB `notify_contract_limit_crossing` (migration 13+). */
