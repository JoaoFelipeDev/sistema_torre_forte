import { ContractFinancialSnapshot } from '../../types';
import { formatCurrency } from '../../lib/utils';
import AnimatedCurrency from './AnimatedCurrency';

interface FinancialWaterfallProps {
  data: ContractFinancialSnapshot;
  compact?: boolean;
  /** Oculta título interno (quando o painel pai já tem cabeçalho) */
  hideTitle?: boolean;
  /** Sem wrapper .panel — para embutir em dashboard-panel */
  bare?: boolean;
}

interface StageRow {
  label: string;
  value: number;
  color: string;
  trackClass: string;
}

function pctOfTotal(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (Math.abs(value) / total) * 100));
}

export default function FinancialWaterfall({
  data,
  compact = false,
  hideTitle = false,
  bare = false,
}: FinancialWaterfallProps) {
  const total = Math.max(data.total, 0);
  const base = total || 1;
  const committedPct = pctOfTotal(data.committed, base);
  const saldoPct = pctOfTotal(data.availableBalance, base);

  const stages: StageRow[] = compact
    ? [
        { label: 'Empenhado', value: data.committed, color: 'bg-brass-500', trackClass: 'from-brass-500/80 to-brass-500/40' },
        { label: 'Executado', value: data.executed, color: 'bg-accent-orange', trackClass: 'from-accent-orange/80 to-accent-orange/40' },
        { label: 'Pago', value: data.paid, color: 'bg-accent-purple', trackClass: 'from-accent-purple/80 to-accent-purple/40' },
      ]
    : [
        { label: 'Empenhado', value: data.committed, color: 'bg-brass-500', trackClass: 'from-brass-500/80 to-brass-500/40' },
        { label: 'Executado', value: data.executed, color: 'bg-accent-orange', trackClass: 'from-accent-orange/80 to-accent-orange/40' },
        { label: 'Faturado', value: data.invoiced, color: 'bg-accent-purple', trackClass: 'from-accent-purple/80 to-accent-purple/40' },
        { label: 'Pago', value: data.paid, color: 'bg-accent-gray', trackClass: 'from-accent-gray/90 to-accent-gray/50' },
      ];

  const wrapperClass = bare
    ? 'space-y-4'
    : `panel ${compact ? 'p-4' : 'p-5'} space-y-4`;

  return (
    <div className={wrapperClass}>
      {!hideTitle && (
        <h3 className="text-sm font-display font-semibold text-fog-100 uppercase tracking-wide">
          Fluxo Financeiro
        </h3>
      )}

      {/* Visão geral: quanto do contratado já foi empenhado vs saldo */}
      <div className="rounded-xl bg-navy-800/60 border border-steel-600/20 p-3 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-steel-400">Contratado</p>
            <AnimatedCurrency value={total} className="text-lg font-bold text-fog-100" />
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-steel-400">Saldo disponível</p>
            <AnimatedCurrency
              value={data.availableBalance}
              className={`text-lg font-bold ${data.availableBalance < 0 ? 'text-signal-red-600' : 'text-signal-green-600'}`}
            />
            <p className="text-[10px] text-steel-500 mt-0.5">{saldoPct.toFixed(1)}% livre</p>
          </div>
        </div>

        <div>
          <div className="flex justify-between text-[10px] text-steel-400 mb-1.5">
            <span>Utilização do contrato</span>
            <span className="font-mono text-brass-500">{committedPct.toFixed(1)}% empenhado</span>
          </div>
          <div className="h-3 rounded-full bg-navy-950 border border-steel-600/25 overflow-hidden flex">
            {data.committed > 0 && (
              <div
                className="h-full bg-brass-500 transition-all duration-700"
                style={{ width: `${committedPct}%`, minWidth: '3px' }}
                title={`Empenhado: ${formatCurrency(data.committed)}`}
              />
            )}
            <div
              className={`h-full flex-1 transition-all duration-700 ${data.availableBalance < 0 ? 'bg-signal-red-600/80' : 'bg-signal-green-600/35'}`}
              title={`Saldo: ${formatCurrency(data.availableBalance)}`}
            />
          </div>
          <div className="flex gap-4 mt-2 text-[10px]">
            <span className="flex items-center gap-1.5 text-steel-400">
              <span className="w-2 h-2 rounded-sm bg-brass-500" /> Empenhado
            </span>
            <span className="flex items-center gap-1.5 text-steel-400">
              <span className="w-2 h-2 rounded-sm bg-signal-green-600/50" /> Saldo
            </span>
          </div>
        </div>
      </div>

      {/* Etapas: cada barra proporcional ao CONTRATADO (referência fixa) */}
      <div className="space-y-2.5">
        {stages.map((stage) => {
          const stagePct = pctOfTotal(stage.value, base);
          return (
            <div key={stage.label} className="group">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[11px] text-steel-400 font-medium">{stage.label}</span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-steel-500 tabular-nums">
                    {stagePct.toFixed(1)}%
                  </span>
                  <AnimatedCurrency value={stage.value} className="text-xs font-bold text-fog-100 tabular-nums" />
                </div>
              </div>
              <div className="h-2 rounded-full bg-navy-950 border border-steel-600/20 overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${stage.trackClass} transition-all duration-700`}
                  style={{ width: `${stagePct}%`, minWidth: stage.value > 0 ? '4px' : 0 }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {!compact && data.pctExecuted > 0 && data.committed > 0 && (
        <p className="text-[10px] text-steel-500 border-t border-steel-600/15 pt-2">
          Execução sobre empenho: <span className="font-mono text-fog-200">{data.pctExecuted.toFixed(1)}%</span>
          {' '}({formatCurrency(data.executed)} de {formatCurrency(data.committed)})
        </p>
      )}

      {data.availableBalance < 0 && (
        <p className="text-xs text-signal-red-600 font-medium bg-signal-red-600/10 border border-signal-red-600/20 rounded-lg px-3 py-2">
          Saldo negativo: contrato excedeu o limite em {formatCurrency(Math.abs(data.availableBalance))}
        </p>
      )}
    </div>
  );
}
