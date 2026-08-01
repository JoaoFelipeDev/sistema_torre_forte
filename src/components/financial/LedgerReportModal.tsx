import { useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import Modal from '../Modal';
import ExportModal from '../ExportModal';
import { supabase } from '../../lib/supabase';
import {
  LEDGER_EXPORT_COLUMNS,
  LedgerTransaction,
  buildLedgerExportFilters,
  buildLedgerExportSummary,
  fetchContractLedger,
  mapLedgerToExportRows,
} from '../../lib/ledger-export';
import { toast } from '../../lib/toast';

interface ContractOption {
  id: string;
  contract_number: string;
  clients?: { razao_social?: string } | null;
}

interface LedgerReportModalProps {
  open: boolean;
  onClose: () => void;
}

export default function LedgerReportModal({ open, onClose }: LedgerReportModalProps) {
  const [contracts, setContracts] = useState<ContractOption[]>([]);
  const [contractId, setContractId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingContracts, setLoadingContracts] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [ledgerData, setLedgerData] = useState<LedgerTransaction[]>([]);

  useEffect(() => {
    if (!open) return;
    setLoadingContracts(true);
    supabase
      .from('contracts')
      .select('id, contract_number, clients(razao_social)')
      .order('contract_number')
      .then(({ data }) => {
        setContracts((data ?? []) as ContractOption[]);
        if (data?.[0]) setContractId(data[0].id);
        setLoadingContracts(false);
      });
  }, [open]);

  const selected = contracts.find((c) => c.id === contractId);

  async function handleExport() {
    if (!contractId) {
      toast.error('Selecione um contrato.');
      return;
    }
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

  const contractNumber = selected?.contract_number ?? '-';
  const clientName = selected?.clients?.razao_social;
  const filters = buildLedgerExportFilters(contractNumber, clientName, dateFrom || undefined, dateTo || undefined);

  return (
    <>
      <Modal open={open} onClose={onClose} title="Livro-razão por Contrato" size="md">
        <div className="space-y-4">
          <p className="text-sm text-steel-400">
            Exporte todas as movimentações financeiras de um contrato, com filtro opcional por período.
          </p>

          {loadingContracts ? (
            <div className="flex justify-center py-6">
              <Loader2 size={22} className="animate-spin text-brass-500" />
            </div>
          ) : (
            <>
              <div>
                <label className="form-label">Contrato *</label>
                <select
                  value={contractId}
                  onChange={(e) => setContractId(e.target.value)}
                  className="form-select"
                >
                  {contracts.length === 0 ? (
                    <option value="">Nenhum contrato cadastrado</option>
                  ) : (
                    contracts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.contract_number} — {c.clients?.razao_social ?? 'Sem cliente'}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="form-label">De</label>
                  <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="form-input" />
                </div>
                <div>
                  <label className="form-label">Até</label>
                  <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="form-input" />
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
            <button
              type="button"
              onClick={handleExport}
              disabled={loading || !contractId}
              className="btn-primary"
            >
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              Exportar
            </button>
          </div>
        </div>
      </Modal>

      <ExportModal
        open={exportOpen}
        onClose={() => { setExportOpen(false); onClose(); }}
        title="Livro-razão do Contrato"
        subtitle="Torre Forte — Relatórios"
        columns={LEDGER_EXPORT_COLUMNS}
        rows={mapLedgerToExportRows(ledgerData)}
        filters={filters}
        summary={buildLedgerExportSummary(ledgerData, contractNumber)}
        filename={`ledger-${contractNumber.replace(/[^\w-]/g, '_')}`}
        columnStyles={{
          observacoes: { wrap: true, width: '22%' },
          data_hora: { width: '14%' },
        }}
      />
    </>
  );
}
