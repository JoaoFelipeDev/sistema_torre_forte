import { useEffect, useMemo, useState } from 'react';
import { Contract, FinancialTransaction } from '../../types';
import { supabase } from '../../lib/supabase';
import { getContractFinancials, ALERT_THRESHOLD } from '../../lib/finance';
import FinancialWaterfall from './FinancialWaterfall';
import FinancialKpiGrid from './FinancialKpiGrid';
import LedgerTimeline from './LedgerTimeline';
import LedgerExportControls from './LedgerExportControls';
import AnimatedCurrency from './AnimatedCurrency';
import DonutChart from '../dashboard/DonutChart';

interface ContractFinancialPanelProps {
  contract: Contract;
  showLedger?: boolean;
  compact?: boolean;
  clientName?: string;
}

export default function ContractFinancialPanel({
  contract,
  showLedger = true,
  compact = false,
  clientName,
}: ContractFinancialPanelProps) {
  const financials = getContractFinancials(contract);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const isAlert = financials.pctContractUsed >= ALERT_THRESHOLD;

  const consumptionDonut = useMemo(() => {
    const executed = Math.max(0, financials.executed);
    const remaining = Math.max(0, financials.contractRemaining);
    if (executed <= 0 && remaining <= 0) {
      return [{ label: 'Sem dados', value: 1, color: '#E5E7EB' }];
    }
    return [
      { label: 'Executado', value: executed || 0.0001, color: '#FF6B00' },
      { label: 'Saldo contratual', value: remaining || 0.0001, color: '#D4D4D4' },
    ];
  }, [financials.executed, financials.contractRemaining]);

  useEffect(() => {
    if (!showLedger) return;
    setLoadingLedger(true);
    supabase
      .from('financial_transactions')
      .select('*')
      .eq('contract_id', contract.id)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data }) => {
        setTransactions((data ?? []) as FinancialTransaction[]);
        setLoadingLedger(false);
      });
  }, [contract.id, showLedger]);

  return (
    <div className="space-y-5">
      <FinancialKpiGrid
        data={financials}
        contractId={contract.id}
        contractNumber={contract.contract_number}
        variant="gestor"
      />

      {isAlert && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-signal-red-600/30 bg-signal-red-600/5">
          <span className="w-2 h-2 rounded-full bg-signal-red-600 animate-pulse" />
          <p className="text-xs text-signal-red-600 font-medium">
            Contrato executou {financials.pctContractUsed.toFixed(1)}% do valor — acima do limiar de {ALERT_THRESHOLD}%
          </p>
        </div>
      )}

      <div className={`grid gap-5 ${compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'}`}>
        <div className={`${compact ? '' : 'lg:col-span-4'} flex flex-col items-center justify-center rounded-xl border border-accent-gray/70 bg-navy-800/40 px-4 py-6`}>
          <DonutChart
            data={consumptionDonut}
            size={compact ? 120 : 140}
            strokeWidth={compact ? 16 : 18}
            centerValue={`${financials.pctContractUsed.toFixed(0)}%`}
            centerLabel="Utilizado"
          />
          <p className="mt-4 text-[10px] font-display font-semibold uppercase tracking-wider text-steel-500">
            Saldo contratual
          </p>
          <AnimatedCurrency
            value={financials.contractRemaining}
            className={`mt-1 text-xl font-display font-bold tabular-nums ${
              financials.contractRemaining < 0 ? 'text-signal-red-600' : 'text-brass-500'
            }`}
          />
          <p className="mt-1 text-[11px] text-steel-500">
            Saldo p/ execução:{' '}
            <span className="font-mono text-fog-100">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financials.executionBalance)}
            </span>
          </p>
          <p className="mt-1 text-[11px] text-steel-500">
            de <span className="font-mono text-fog-100">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(financials.total)}</span> contratados
          </p>
        </div>

        <div className={compact ? '' : 'lg:col-span-8'}>
          <h4 className="mb-3 text-xs font-display font-semibold uppercase tracking-wider text-fog-100">
            Fluxo financeiro
          </h4>
          <FinancialWaterfall data={financials} compact={compact} bare hideTitle hideStages />
        </div>
      </div>

      {showLedger && (
        <div className="space-y-3 border-t border-accent-gray/60 pt-4">
          <h4 className="text-xs font-display font-semibold uppercase tracking-wider text-fog-100">
            Movimentações
          </h4>
          <LedgerExportControls
            contractId={contract.id}
            contractNumber={contract.contract_number}
            clientName={clientName}
            compact
          />
          <LedgerTimeline transactions={transactions} loading={loadingLedger} />
        </div>
      )}
    </div>
  );
}
