import { useEffect, useState } from 'react';
import { ContractFinancialSnapshot } from '../../types';
import Modal from '../Modal';
import { getFinancialMetricDefinition, FinancialMetricId } from '../../lib/financial-metric-help';
import {
  fetchFinancialMetricBreakdown,
  formatBreakdownDate,
  formatBreakdownTotal,
  FinancialBreakdownLine,
} from '../../lib/financial-metric-breakdown';
import { formatCurrency } from '../../lib/utils';

interface FinancialMetricDetailModalProps {
  open: boolean;
  onClose: () => void;
  metricId: FinancialMetricId | null;
  data: ContractFinancialSnapshot;
  contractId?: string;
  contractNumber?: string;
  aggregate?: boolean;
}

export default function FinancialMetricDetailModal({
  open,
  onClose,
  metricId,
  data,
  contractId,
  contractNumber,
  aggregate = false,
}: FinancialMetricDetailModalProps) {
  const [lines, setLines] = useState<FinancialBreakdownLine[]>([]);
  const [emptyMessage, setEmptyMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !metricId) return;

    if (aggregate || !contractId) {
      setLines([]);
      setEmptyMessage('Selecione um contrato específico para ver o detalhamento por OS ou empenho.');
      setLoading(false);
      return;
    }

    setLoading(true);
    fetchFinancialMetricBreakdown(contractId, metricId)
      .then((result) => {
        setLines(result.lines);
        setEmptyMessage(result.emptyMessage);
      })
      .finally(() => setLoading(false));
  }, [open, metricId, contractId, aggregate]);

  if (!metricId) return null;

  const def = getFinancialMetricDefinition(metricId);
  const linesTotal = formatBreakdownTotal(lines);
  const showLines = !aggregate && contractId && lines.length > 0;
  const total = showLines ? linesTotal : def.getValue(data);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={def.modalTitle}
      size="lg"
    >
      <div className="space-y-5" data-testid={`financial-metric-modal-${metricId}`}>
        {contractNumber && (
          <p className="text-xs text-ink-muted">
            Contrato <span className="font-mono font-semibold text-brass-600">{contractNumber}</span>
          </p>
        )}

        <p className="text-sm text-ink leading-relaxed">{def.modalIntro}</p>

        <div className="rounded-xl border border-accent-gray bg-canvas/60 px-4 py-3">
          <p className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold mb-1">Fórmula</p>
          <p className="text-sm font-mono text-ink">{def.getFormula(data)}</p>
        </div>

        <div className="rounded-xl border border-brass-500/30 bg-brass-500/5 px-4 py-3 flex items-center justify-between gap-4">
          <span className="text-sm font-medium text-ink">Total registrado</span>
          <span className="text-lg font-mono font-bold text-ink tabular-nums">{formatCurrency(total)}</span>
        </div>

        {loading && (
          <div className="flex justify-center py-8">
            <div className="w-6 h-6 border-2 border-brass-500 border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {!loading && (
          <div className="space-y-3">
            <h4 className="text-xs font-display font-semibold uppercase tracking-wider text-ink-muted">
              Composição do valor
            </h4>

            {showLines ? (
              <>
                <div className="max-h-64 overflow-y-auto rounded-xl border border-accent-gray divide-y divide-accent-gray/70">
                  {lines.map((line) => (
                    <div key={line.id} className="flex items-start justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink truncate">{line.label}</p>
                        {line.sublabel && (
                          <p className="text-xs text-ink-muted mt-0.5">{line.sublabel}</p>
                        )}
                        {line.date && (
                          <p className="text-[10px] text-ink-muted/80 mt-0.5">{formatBreakdownDate(line.date)}</p>
                        )}
                      </div>
                      <span className="text-sm font-mono font-semibold text-ink tabular-nums shrink-0">
                        {formatCurrency(line.amount)}
                      </span>
                    </div>
                  ))}
                </div>
                {Math.abs(linesTotal - total) > 0.01 && metricId === 'empenhado' && (
                  <p className="text-xs text-ink-muted">
                    Soma das linhas: {formatCurrency(linesTotal)} (pode diferir por arredondamentos ou ajustes manuais)
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-ink-muted rounded-xl border border-accent-gray/80 bg-canvas/40 px-4 py-3">
                {aggregate || !contractId ? emptyMessage : emptyMessage}
              </p>
            )}
          </div>
        )}

        {(metricId === 'executado' || metricId === 'faturado') && data.executed > data.invoiced && data.invoiced > 0 && (
          <div className="rounded-xl border border-accent-orange/30 bg-accent-orange/5 px-4 py-3 text-xs text-ink leading-relaxed">
            <strong>Diferença executado × faturado:</strong>{' '}
            {formatCurrency(data.executed - data.invoiced)} em serviços concluídos ainda aguardam nota fiscal.
          </div>
        )}
      </div>
    </Modal>
  );
}
