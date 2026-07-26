import { ContractFinancialSnapshot } from '../../types';
import { formatCurrency } from '../../lib/utils';
import AnimatedCurrency from './AnimatedCurrency';

interface FinancialWaterfallProps {
  data: ContractFinancialSnapshot;
  compact?: boolean;
}

export default function FinancialWaterfall({ data, compact = false }: FinancialWaterfallProps) {
  const steps = [
    { label: 'Contratado', value: data.total, color: 'bg-navy-950' },
    { label: 'Empenhado', value: data.committed, color: 'bg-brass-500' },
    { label: 'Executado', value: data.executed, color: 'bg-steel-600' },
    { label: 'Faturado', value: data.invoiced, color: 'bg-steel-600/70' },
    { label: 'Pago', value: data.paid, color: 'bg-signal-green-600' },
    { label: 'Saldo', value: data.availableBalance, color: data.availableBalance < 0 ? 'bg-signal-red-600' : 'bg-signal-green-600/80' },
  ];

  const maxVal = Math.max(...steps.map((s) => Math.abs(s.value)), 1);

  return (
    <div className={`panel ${compact ? 'p-4' : 'p-5'}`}>
      <h3 className="text-sm font-display font-semibold text-navy-950 mb-4 uppercase tracking-wide">
        Funil Financeiro
      </h3>
      <div className={`grid ${compact ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'} gap-3`}>
        {steps.map((step, i) => {
          const heightPct = Math.max(8, (Math.abs(step.value) / maxVal) * 100);
          return (
            <div key={step.label} className="flex flex-col items-center gap-2">
              <div className="w-full flex flex-col items-center justify-end h-24 bg-fog-100 rounded-lg border border-steel-600/10 p-2">
                <div
                  className={`w-full rounded-md ${step.color} transition-all duration-700`}
                  style={{ height: `${heightPct}%`, minHeight: '4px' }}
                />
              </div>
              <div className="text-center">
                <p className="text-[10px] uppercase tracking-wide text-steel-600 font-medium">{step.label}</p>
                <AnimatedCurrency value={step.value} className="text-xs font-bold text-navy-950" />
              </div>
              {i < steps.length - 1 && !compact && (
                <span className="hidden lg:block text-steel-600/40 text-xs">→</span>
              )}
            </div>
          );
        })}
      </div>
      {data.availableBalance < 0 && (
        <p className="mt-3 text-xs text-signal-red-600 font-medium">
          Saldo negativo: contrato excedeu o limite em {formatCurrency(Math.abs(data.availableBalance))}
        </p>
      )}
    </div>
  );
}
