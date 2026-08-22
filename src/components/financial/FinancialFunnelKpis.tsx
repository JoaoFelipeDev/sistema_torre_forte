import { Banknote, CircleDollarSign, DollarSign, Hammer, Lock } from 'lucide-react';
import { ContractFinancialSnapshot } from '../../types';
import { formatCurrency } from '../../lib/utils';
import KpiCard from '../dashboard/KpiCard';

interface FinancialFunnelKpisProps {
  data: ContractFinancialSnapshot;
}

function pctOfTotal(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (Math.abs(value) / total) * 100));
}

export default function FinancialFunnelKpis({ data }: FinancialFunnelKpisProps) {
  const total = Math.max(data.total, 0);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-4">
        <KpiCard
          label="Contratado"
          value={total}
          icon={<DollarSign size={18} />}
          format="currency"
          accent="steel"
        />
        <KpiCard
          label="Saldo Contratual"
          value={data.contractRemaining}
          icon={<CircleDollarSign size={18} />}
          format="currency"
          accent="green"
          subtitle={`${pctOfTotal(data.contractRemaining, total).toFixed(1)}% livre`}
        />
        <KpiCard
          label="Empenhado"
          value={data.committed}
          icon={<Lock size={18} />}
          format="currency"
          accent="lime"
          subtitle={`${pctOfTotal(data.committed, total).toFixed(1)}% do contratado`}
        />
        <KpiCard
          label="Executado"
          value={data.executed}
          icon={<Hammer size={18} />}
          format="currency"
          accent="orange"
          subtitle={`${pctOfTotal(data.executed, total).toFixed(1)}% do contratado`}
        />
        <KpiCard
          label="Pago"
          value={data.paid}
          icon={<Banknote size={18} />}
          format="currency"
          accent="purple"
          subtitle={`${pctOfTotal(data.paid, total).toFixed(1)}% do contratado`}
        />
      </div>

      {data.contractRemaining < 0 && (
        <p className="text-xs text-signal-red-600 font-medium bg-signal-red-600/10 border border-signal-red-600/20 rounded-lg px-3 py-2">
          Saldo contratual negativo: contrato excedeu o limite em {formatCurrency(Math.abs(data.contractRemaining))}
        </p>
      )}
      {data.executionBalance < 0 && (
        <p className="text-xs text-amber-700 font-medium bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
          Executado ultrapassa o empenhado em {formatCurrency(Math.abs(data.executionBalance))} — novo empenho necessário
        </p>
      )}
    </div>
  );
}
