import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import ExportModal from '../ExportModal';
import {
  LEDGER_EXPORT_COLUMNS,
  LedgerTransaction,
  buildLedgerExportFilters,
  buildLedgerExportSummary,
  fetchContractLedger,
  mapLedgerToExportRows,
} from '../../lib/ledger-export';
import { toast } from '../../lib/toast';

interface LedgerExportControlsProps {
  contractId: string;
  contractNumber: string;
  clientName?: string;
  compact?: boolean;
}

export default function LedgerExportControls({
  contractId,
  contractNumber,
  clientName,
  compact = false,
}: LedgerExportControlsProps) {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [ledgerData, setLedgerData] = useState<LedgerTransaction[]>([]);

  async function handlePrepareExport() {
    setLoading(true);
    try {
      const transactions = await fetchContractLedger(contractId, dateFrom || undefined, dateTo || undefined);
      if (transactions.length === 0) {
        toast.error('Nenhuma movimentação no período selecionado.');
        return;
      }
      setLedgerData(transactions);
      setExportOpen(true);
    } catch {
      toast.error('Erro ao carregar livro-razão.');
    } finally {
      setLoading(false);
    }
  }

  const filters = buildLedgerExportFilters(contractNumber, clientName, dateFrom || undefined, dateTo || undefined);
  const exportRows = mapLedgerToExportRows(ledgerData);
  const summary = buildLedgerExportSummary(ledgerData, contractNumber);

  return (
    <>
      <div className={`flex flex-wrap items-end gap-3 ${compact ? '' : 'panel p-4'}`}>
        {!compact && (
          <p className="w-full text-xs font-semibold text-steel-400 uppercase tracking-wide">Exportar livro-razão</p>
        )}
        <div className="flex-1 min-w-[140px]">
          <label className="form-label text-xs">De</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="form-input py-2 text-sm"
          />
        </div>
        <div className="flex-1 min-w-[140px]">
          <label className="form-label text-xs">Até</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="form-input py-2 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={handlePrepareExport}
          disabled={loading}
          className="btn-secondary shrink-0"
          data-testid="export-ledger-button"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
          Exportar ledger
        </button>
      </div>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Livro-razão do Contrato"
        subtitle="Torre Forte — Movimentações financeiras"
        columns={LEDGER_EXPORT_COLUMNS}
        rows={exportRows}
        filters={filters}
        summary={summary}
        filename={`ledger-${contractNumber.replace(/[^\w-]/g, '_')}`}
        columnStyles={{
          observacoes: { wrap: true, width: '22%' },
          data_hora: { width: '14%' },
        }}
      />
    </>
  );
}
