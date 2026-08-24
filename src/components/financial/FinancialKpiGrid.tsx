import { useState, type ReactNode } from 'react';
import {
  Banknote,
  CircleDollarSign,
  DollarSign,
  FileCheck2,
  Hammer,
  Lock,
} from 'lucide-react';
import { ContractFinancialSnapshot } from '../../types';
import {
  FinancialMetricId,
  FinancialMetricVariant,
  getMetricsForVariant,
} from '../../lib/financial-metric-help';
import FinancialKpiCard from './FinancialKpiCard';
import FinancialMetricDetailModal from './FinancialMetricDetailModal';

const METRIC_ICONS: Record<FinancialMetricId, ReactNode> = {
  contratado: <DollarSign size={18} />,
  saldo_contratual: <CircleDollarSign size={18} />,
  empenhado: <Lock size={18} />,
  executado: <Hammer size={18} />,
  faturado: <FileCheck2 size={18} />,
  pago: <Banknote size={18} />,
};

const METRIC_ACCENTS: Record<FinancialMetricId, 'lime' | 'green' | 'purple' | 'steel' | 'orange'> = {
  contratado: 'steel',
  saldo_contratual: 'green',
  empenhado: 'lime',
  executado: 'orange',
  faturado: 'purple',
  pago: 'purple',
};

interface FinancialKpiGridProps {
  data: ContractFinancialSnapshot;
  contractId?: string;
  contractNumber?: string;
  aggregate?: boolean;
  variant?: FinancialMetricVariant;
  className?: string;
}

export default function FinancialKpiGrid({
  data,
  contractId,
  contractNumber,
  aggregate = false,
  variant = 'gestor',
  className = '',
}: FinancialKpiGridProps) {
  const [activeMetric, setActiveMetric] = useState<FinancialMetricId | null>(null);
  const metrics = getMetricsForVariant(variant);
  const colClass = variant === 'full'
    ? 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-6'
    : 'grid-cols-2 lg:grid-cols-4';

  return (
    <>
      <div
        className={`grid ${colClass} gap-3 md:gap-4 ${className}`}
        data-testid="financial-kpi-grid"
      >
        {metrics.map((metric) => (
          <FinancialKpiCard
            key={metric.id}
            label={metric.label}
            value={metric.getValue(data)}
            icon={METRIC_ICONS[metric.id]}
            tooltip={metric.tooltip}
            subtitle={metric.getSubtitle?.(data)}
            format="currency"
            accent={METRIC_ACCENTS[metric.id]}
            onHelpClick={() => setActiveMetric(metric.id)}
            testId={`financial-kpi-${metric.id}`}
          />
        ))}
      </div>

      <FinancialMetricDetailModal
        open={activeMetric !== null}
        onClose={() => setActiveMetric(null)}
        metricId={activeMetric}
        data={data}
        contractId={contractId}
        contractNumber={contractNumber}
        aggregate={aggregate}
      />
    </>
  );
}
