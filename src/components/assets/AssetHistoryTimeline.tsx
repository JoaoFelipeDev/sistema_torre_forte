import { useEffect, useState } from 'react';
import { ClipboardList, Loader2 } from 'lucide-react';
import {
  AssetHistoryEntry,
  AssetHistoryKind,
  fetchAssetServiceHistory,
  sumApprovedValue,
} from '../../lib/asset-history';
import { formatCurrency, formatDate, getMaintenanceTypeLabel, OS_STATUS_COLORS } from '../../lib/utils';

interface AssetHistoryTimelineProps {
  kind: AssetHistoryKind;
  assetId: string;
}

export default function AssetHistoryTimeline({ kind, assetId }: AssetHistoryTimelineProps) {
  const [entries, setEntries] = useState<AssetHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    fetchAssetServiceHistory(kind, assetId)
      .then(setEntries)
      .catch(() => setError('Erro ao carregar histórico de OS.'))
      .finally(() => setLoading(false));
  }, [kind, assetId]);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 size={22} className="animate-spin text-brass-500" />
      </div>
    );
  }

  if (error) {
    return <p className="text-sm text-red-400 text-center py-6">{error}</p>;
  }

  if (entries.length === 0) {
    return (
      <div className="text-center py-10 text-steel-500 text-sm">
        <ClipboardList size={28} className="mx-auto mb-2 opacity-40" />
        Nenhuma ordem de serviço registrada para este ativo.
      </div>
    );
  }

  const totalCost = sumApprovedValue(entries);

  return (
    <div className="space-y-4" data-testid="asset-history-timeline">
      <div className="flex items-center justify-between gap-3 fin-tile px-4 py-3">
        <div>
          <p className="text-xs text-steel-400 uppercase">Total empenhado (OS)</p>
          <p className="text-lg font-bold text-fog-100">{formatCurrency(totalCost)}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-steel-400 uppercase">Ordens</p>
          <p className="text-lg font-bold text-brass-500">{entries.length}</p>
        </div>
      </div>

      <div className="space-y-2 max-h-96 overflow-y-auto">
        {entries.map((entry) => (
          <div
            key={entry.id}
            className="rounded-lg border border-steel-600/20 bg-navy-800/40 px-4 py-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="os-ref text-xs">{entry.os_number}</span>
                  <span className={`badge ${OS_STATUS_COLORS[entry.status] ?? 'bg-navy-800 text-steel-400'}`}>
                    {entry.statusLabel}
                  </span>
                  <span className="text-[10px] text-steel-500">{getMaintenanceTypeLabel(entry.maintenance_type)}</span>
                </div>
                <p className="text-sm font-medium text-fog-100 mt-1 truncate">{entry.title}</p>
                <p className="text-xs text-steel-500 mt-0.5">
                  Aberta {formatDate(entry.opened_at)}
                  {entry.finished_at && ` · Finalizada ${formatDate(entry.finished_at)}`}
                  {entry.credenciado && ` · ${entry.credenciado}`}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-xs text-steel-500">Valor aprovado</p>
                <p className="font-mono font-bold text-sm text-emerald-400">
                  {entry.approved_value > 0 ? formatCurrency(entry.approved_value) : '—'}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
