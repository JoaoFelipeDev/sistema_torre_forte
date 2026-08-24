import { ContractFinancialSnapshot } from '../../types';
import FinancialKpiGrid from './FinancialKpiGrid';

interface FinancialFunnelKpisProps {
  data: ContractFinancialSnapshot;
  contractId?: string;
  contractNumber?: string;
  /** Visão agregada (vários contratos) — modal sem detalhamento por OS */
  aggregate?: boolean;
}

export default function FinancialFunnelKpis({
  data,
  contractId,
  contractNumber,
  aggregate = false,
}: FinancialFunnelKpisProps) {
  return (
    <FinancialKpiGrid
      data={data}
      contractId={contractId}
      contractNumber={contractNumber}
      aggregate={aggregate}
      variant="gestor"
    />
  );
}
