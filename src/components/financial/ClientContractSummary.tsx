import { useMemo, useState } from 'react';
import { CircleDollarSign, DollarSign, TrendingDown } from 'lucide-react';
import { Contract, ServiceOrder } from '../../types';
import { getContractFinancials } from '../../lib/finance';
import FinancialKpiCard from './FinancialKpiCard';
import FinancialMetricDetailModal from './FinancialMetricDetailModal';
import { FinancialMetricId } from '../../lib/financial-metric-help';
import { formatCurrency } from '../../lib/utils';

const DONE_STATUSES = ['finalizada', 'faturada', 'paga'] as const;

interface ClientContractSummaryProps {
  contract: Contract;
  orders: Pick<ServiceOrder, 'id' | 'os_number' | 'title' | 'status' | 'approved_value'>[];
}

export default function ClientContractSummary({ contract, orders }: ClientContractSummaryProps) {
  const [activeMetric, setActiveMetric] = useState<FinancialMetricId | null>(null);

  const utilized = useMemo(
    () => orders
      .filter((o) => DONE_STATUSES.includes(o.status as (typeof DONE_STATUSES)[number]))
      .reduce((sum, o) => sum + (o.approved_value ?? 0), 0),
    [orders],
  );

  const financials = getContractFinancials(contract);
  const saldo = Math.max(0, contract.total_value - utilized);
  const pctUsed = contract.total_value > 0 ? (utilized / contract.total_value) * 100 : 0;

  const snapshot = {
    ...financials,
    executed: utilized,
    invoiced: utilized,
    contractRemaining: saldo,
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
          value={utilized}
          icon={<TrendingDown size={18} />}
          tooltip="Soma dos valores aprovados dos serviços já concluídos. É o mesmo valor que aparece em cada OS."
          subtitle={`${pctUsed.toFixed(1)}% utilizado`}
          format="currency"
          accent="orange"
          onHelpClick={() => setActiveMetric('executado')}
          testId="cliente-kpi-gasto"
        />
        <FinancialKpiCard
          label="Saldo Disponível"
          value={saldo}
          icon={<CircleDollarSign size={18} />}
          tooltip="Quanto ainda resta do contrato para novos serviços (contrato − gasto)."
          subtitle={`${(100 - pctUsed).toFixed(1)}% livre`}
          format="currency"
          accent="green"
          onHelpClick={() => setActiveMetric('saldo_contratual')}
          testId="cliente-kpi-saldo"
        />
      </div>

      {utilized > 0 && (
        <div className="rounded-xl border border-accent-gray/70 bg-canvas/40 px-4 py-3 text-xs text-ink-muted leading-relaxed">
          Seus serviços concluídos somam <strong className="text-ink">{formatCurrency(utilized)}</strong>.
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
