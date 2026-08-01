import { useEffect, useState } from 'react';
import { Contract, FinancialTransaction } from '../../types';
import { supabase } from '../../lib/supabase';
import { getContractFinancials, ALERT_THRESHOLD } from '../../lib/finance';
import BalanceGauge from './BalanceGauge';
import FinancialWaterfall from './FinancialWaterfall';
import LedgerTimeline from './LedgerTimeline';
import LedgerExportControls from './LedgerExportControls';
import AnimatedCurrency from './AnimatedCurrency';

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
  const isAlert = financials.pctCommitted >= ALERT_THRESHOLD;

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
    <div className="space-y-4">
      {isAlert && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-signal-red-600/30 bg-signal-red-600/5">
          <span className="w-2 h-2 rounded-full bg-signal-red-600 animate-pulse" />
          <p className="text-xs text-signal-red-600 font-medium">
            Contrato consumiu {financials.pctCommitted.toFixed(1)}% do valor — acima do limiar de {ALERT_THRESHOLD}%
          </p>
        </div>
      )}

      <div className={`grid ${compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-3'} gap-4`}>
        <div className="panel p-5 flex flex-col items-center justify-center">
          <BalanceGauge pctCommitted={financials.pctCommitted} label="Consumo do contrato" />
          <div className="mt-3 text-center">
            <p className="text-xs text-steel-600">Saldo disponível</p>
            <AnimatedCurrency
              value={financials.availableBalance}
              className={`text-lg font-bold ${financials.availableBalance < 0 ? 'text-signal-red-600' : 'text-signal-green-600'}`}
            />
          </div>
        </div>

        <div className={compact ? '' : 'lg:col-span-2'}>
          <FinancialWaterfall data={financials} compact={compact} />
        </div>
      </div>

      {showLedger && (
        <>
          <LedgerExportControls
            contractId={contract.id}
            contractNumber={contract.contract_number}
            clientName={clientName}
          />
          <LedgerTimeline transactions={transactions} loading={loadingLedger} />
        </>
      )}
    </div>
  );
}
