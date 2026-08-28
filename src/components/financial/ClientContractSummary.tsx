import { useMemo, useState } from 'react';
import { CircleDollarSign, DollarSign, TrendingDown } from 'lucide-react';
import { Contract, ServiceOrder } from '../../types';
import { getApprovalBalance, getContractFinancials, sumPendingApprovedValue } from '../../lib/finance';
import FinancialKpiCard from './FinancialKpiCard';
import FinancialMetricDetailModal from './FinancialMetricDetailModal';
import { FinancialMetricId } from '../../lib/financial-metric-help';
import { formatCurrency } from '../../lib/utils';

interface ClientContractSummaryProps {
  contract: Contract;
  orders: Pick<ServiceOrder, 'id' | 'os_number' | 'title' | 'status' | 'approved_value'>[];
}

export default function ClientContractSummary({ contract, orders }: ClientContractSummaryProps) {
  const [activeMetric, setActiveMetric] = useState<FinancialMetricId | null>(null);

  const pendingReserved = useMemo(() => sumPendingApprovedValue(orders), [orders]);
  const approvalBalance = useMemo(
    () => getApprovalBalance(contract, pendingReserved),
    [contract, pendingReserved],
  );

  const executed = contract.executed_value ?? 0;
  const financials = getContractFinancials(contract);
  const saldoContrato = Math.max(0, contract.total_value - executed);
  const pctUsed = contract.total_value > 0 ? (executed / contract.total_value) * 100 : 0;
  const usesEmpenhoPool = (contract.committed_value ?? 0) > 0;

  const snapshot = {
    ...financials,
    executed,
    invoiced: contract.invoiced_value ?? executed,
    contractRemaining: saldoContrato,
    pctContractUsed: pctUsed,
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4" data-testid="cliente-contract-summary">
        <FinancialKpiCard
          label="Valor do Contrato"
          value={contract.total_value}
          icon={<DollarSign size={18} />}
          tooltip="Teto total do seu contrato ativo — o máximo que pode ser utilizado neste período."
          subtitle="Teto do contrato"
          format="currency"
          accent="steel"
          onHelpClick={() => setActiveMetric('contratado')}
          testId="cliente-kpi-contratado"
        />
        <FinancialKpiCard
          label="Gasto no Contrato"
          value={executed}
          icon={<TrendingDown size={18} />}
          tooltip="Valor dos serviços já concluídos (finalizados, faturados ou pagos)."
          subtitle={`${pctUsed.toFixed(1)}% utilizado`}
          format="currency"
          accent="orange"
          onHelpClick={() => setActiveMetric('executado')}
          testId="cliente-kpi-gasto"
        />
        <FinancialKpiCard
          label="Saldo Disponível"
          value={approvalBalance.availableForApproval}
          icon={<CircleDollarSign size={18} />}
          tooltip={
            usesEmpenhoPool
              ? 'Saldo liberado para escolher novas propostas (empenho − gasto − reservas de OS aprovadas).'
              : 'Saldo contratual disponível para escolher novas propostas (contrato − gasto − reservas).'
          }
          subtitle={
            pendingReserved > 0
              ? `${formatCurrency(pendingReserved)} reservado(s)`
              : `${(100 - pctUsed).toFixed(1)}% livre`
          }
          format="currency"
          accent="green"
          onHelpClick={() => setActiveMetric('saldo_contratual')}
          testId="cliente-kpi-saldo"
        />
      </div>

      {usesEmpenhoPool && approvalBalance.availableForApproval < approvalBalance.contractHeadroom && (
        <div className="rounded-xl border border-accent-orange/30 bg-accent-orange/10 px-4 py-3 text-xs text-accent-orange leading-relaxed">
          Há <strong>{formatCurrency(approvalBalance.contractHeadroom)}</strong> de saldo contratual,
          mas apenas <strong>{formatCurrency(approvalBalance.availableForApproval)}</strong> liberados
          para novas propostas via empenho (NE). Solicite novo empenho ao gestor se precisar de mais.
        </div>
      )}

      {executed > 0 && (
        <div className="rounded-xl border border-accent-gray/70 bg-canvas/40 px-4 py-3 text-xs text-ink-muted leading-relaxed">
          Seus serviços concluídos somam <strong className="text-ink">{formatCurrency(executed)}</strong>.
          {' '}Cada OS mostra o mesmo valor aprovado — não há cobrança duplicada.
        </div>
      )}

      <FinancialMetricDetailModal
        open={activeMetric !== null}
        onClose={() => setActiveMetric(null)}
        metricId={activeMetric}
        data={snapshot}
        contractId={contract.id}
        contractNumber={contract.contract_number}
      />
    </div>
  );
}
