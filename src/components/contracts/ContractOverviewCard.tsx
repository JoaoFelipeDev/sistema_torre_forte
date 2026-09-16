import { AlertCircle, ArrowRight, Edit2, ExternalLink, ShieldAlert, Trash2 } from 'lucide-react';
import { Contract } from '../../types';
import { CONTRACT_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';
import { BlockOverdraftBadge } from './BlockOverdraftField';
import { contractObjectiveLabel } from '../../lib/contract-objective';

interface ContractOverviewCardProps {
  contract: Contract;
  canEdit?: boolean;
  selected?: boolean;
  onOpen: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export default function ContractOverviewCard({
  contract: c,
  canEdit = false,
  selected = false,
  onOpen,
  onEdit,
  onDelete,
}: ContractOverviewCardProps) {
  const saldoContrato = c.total_value - c.executed_value;
  const saldoExecucao = c.committed_value - c.executed_value;
  const execOverflow = c.executed_value > c.committed_value;
  const pctEmpenhado = c.total_value > 0 ? Math.min(100, (c.committed_value / c.total_value) * 100) : 0;
  const pctExecutado = c.committed_value > 0 ? Math.min(100, (c.executed_value / c.committed_value) * 100) : 0;
  const pctContratoUsado = c.total_value > 0 ? Math.min(100, (c.executed_value / c.total_value) * 100) : 0;
  const isAlert = pctContratoUsado > 85 || execOverflow;

  return (
    <div
      data-testid="contract-overview-card"
      className={`card p-5 cursor-pointer hover:shadow-md transition-shadow ${
        execOverflow ? 'ring-2 ring-signal-red-600/50' : selected ? 'ring-2 ring-brass-500/50' : ''
      }`}
      onClick={onOpen}
    >
      {execOverflow && (
        <div className="flex items-center gap-2 fin-tile fin-tile-danger rounded-lg px-3 py-2 mb-4">
          <ShieldAlert size={14} className="text-red-500 flex-shrink-0" />
          <p className="text-xs font-semibold text-red-600">
            Executado ultrapassa o empenhado — cadastre nova NE para continuar
          </p>
        </div>
      )}

      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <span className="font-mono text-sm text-brass-500 font-semibold">{c.contract_number}</span>
            {isAlert && !execOverflow && <AlertCircle size={14} className="text-accent-orange" />}
            <span className={`badge ${c.status === 'ativo' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-navy-800 text-steel-400'}`}>
              {CONTRACT_STATUS_LABELS[c.status]}
            </span>
            <BlockOverdraftBadge blockOverdraft={c.block_overdraft} />
            <span className="badge bg-brass-500/15 text-brass-500">
              {contractObjectiveLabel(c.contract_objective)}
            </span>
          </div>
          <p className="text-fog-100 font-medium">{c.clients?.razao_social}</p>
          {c.objective_description && (
            <p className="text-steel-400 text-xs mt-0.5">{c.objective_description}</p>
          )}
          <p className="text-steel-400 text-xs mt-0.5">
            {formatDate(c.start_date)} — {formatDate(c.end_date)}
            {c.cost_center && ` · CC: ${c.cost_center}`}
            {(Number(c.parts_discount_percent) > 0 || Number(c.services_discount_percent) > 0) && (
              <>
                {' · '}Desc. peças {Number(c.parts_discount_percent ?? c.contractual_discount_percent ?? 0).toLocaleString('pt-BR')}%
                {' / '}serv. {Number(c.services_discount_percent ?? c.contractual_discount_percent ?? 0).toLocaleString('pt-BR')}%
              </>
            )}
            {Number(c.parts_discount_percent ?? 0) === 0 && Number(c.services_discount_percent ?? 0) === 0 && Number(c.contractual_discount_percent) > 0 && (
              ` · Desc. ${Number(c.contractual_discount_percent).toLocaleString('pt-BR')}%`
            )}
          </p>
        </div>
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            data-testid="open-contract-detail"
            onClick={onOpen}
            className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"
            title="Abrir contrato"
          >
            <ExternalLink size={15} />
          </button>
          {canEdit && (
            <>
              <button onClick={onEdit} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"><Edit2 size={15} /></button>
              <button onClick={onDelete} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors"><Trash2 size={15} /></button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-3">
        <div className="fin-tile">
          <p className="fin-tile-label">Contratado</p>
          <p className="fin-tile-value">{formatCurrency(c.total_value)}</p>
        </div>
        <div className="relative fin-tile fin-tile-amber">
          <span className="absolute -left-2 top-1/2 -translate-y-1/2 bg-navy-900 border border-steel-600/25 rounded-full w-4 h-4 flex items-center justify-center">
            <ArrowRight size={8} className="text-steel-500" />
          </span>
          <p className="fin-tile-label">Empenhado</p>
          <p className="fin-tile-value">{formatCurrency(c.committed_value)}</p>
        </div>
        <div className={`relative fin-tile ${execOverflow ? 'fin-tile-danger' : 'fin-tile-info'}`}>
          <span className="absolute -left-2 top-1/2 -translate-y-1/2 bg-navy-900 border border-steel-600/25 rounded-full w-4 h-4 flex items-center justify-center">
            <ArrowRight size={8} className="text-steel-500" />
          </span>
          <p className="fin-tile-label">Executado</p>
          <p className="fin-tile-value">{formatCurrency(c.executed_value)}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 mb-3">
        <div className={`fin-tile ${saldoContrato < 0 ? 'fin-tile-danger' : ''}`}>
          <p className="fin-tile-label">Saldo do Contrato</p>
          <p className="text-[10px] text-steel-500">Contratado − Executado</p>
          <p className={`fin-tile-value mt-0.5 ${saldoContrato < 0 ? 'text-red-400' : ''}`}>{formatCurrency(saldoContrato)}</p>
        </div>
        <div className={`fin-tile ${saldoExecucao < 0 ? 'fin-tile-danger' : 'fin-tile-success'}`}>
          <p className="fin-tile-label">Saldo p/ Execução</p>
          <p className="text-[10px] text-steel-500">Empenhado − Executado</p>
          <p className="fin-tile-value mt-0.5">{formatCurrency(saldoExecucao)}</p>
        </div>
      </div>

      {(c.invoiced_value > 0 || c.paid_value > 0) && (
        <div className="grid grid-cols-2 gap-2 mb-3">
          <div className="fin-tile fin-tile-info">
            <p className="fin-tile-label">Faturado</p>
            <p className="fin-tile-value">{formatCurrency(c.invoiced_value)}</p>
          </div>
          <div className="fin-tile fin-tile-success">
            <p className="fin-tile-label">Pago</p>
            <p className="fin-tile-value">{formatCurrency(c.paid_value)}</p>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div>
          <div className="flex justify-between text-[10px] text-steel-400 mb-1">
            <span>Empenho sobre contrato</span>
            <span className={pctEmpenhado > 85 ? 'text-red-500 font-semibold' : ''}>{pctEmpenhado.toFixed(1)}%</span>
          </div>
          <div className="w-full bg-navy-800 rounded-full h-1.5">
            <div className={`h-1.5 rounded-full transition-all ${pctEmpenhado > 85 ? 'bg-signal-red-600' : pctEmpenhado > 70 ? 'bg-accent-orange/100' : 'bg-brass-500'}`} style={{ width: `${pctEmpenhado}%` }} />
          </div>
        </div>
        <div>
          <div className="flex justify-between text-[10px] text-steel-400 mb-1">
            <span>Execução sobre empenho</span>
            <span className={execOverflow ? 'text-red-500 font-semibold' : ''}>{Math.min(100, pctExecutado).toFixed(1)}%</span>
          </div>
          <div className="w-full bg-navy-800 rounded-full h-1.5">
            <div className={`h-1.5 rounded-full transition-all ${execOverflow ? 'bg-signal-red-600' : pctExecutado > 85 ? 'bg-accent-orange' : 'bg-brass-500'}`} style={{ width: `${Math.min(100, pctExecutado)}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}
