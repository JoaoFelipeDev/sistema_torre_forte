import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { uploadContractDocument, getSignedDocumentUrl } from '../../lib/storage';
import { Client, ClientSummary, Contract, ContractStatus } from '../../types';
import { CONTRACT_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';
import Modal from '../Modal';
import PdfUploadField from './PdfUploadField';
import EmpenhosTab from './EmpenhosTab';

interface ContractWithClient extends Contract {
  clients: Client;
}

interface ContractDetailModalProps {
  open: boolean;
  onClose: () => void;
  contract: ContractWithClient | null;
  clients: ClientSummary[];
  canEdit: boolean;
  onUpdated: () => void;
}

type Tab = 'contrato' | 'empenhos';

export default function ContractDetailModal({
  open,
  onClose,
  contract,
  clients,
  canEdit,
  onUpdated,
}: ContractDetailModalProps) {
  const [tab, setTab] = useState<Tab>('contrato');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [contractFile, setContractFile] = useState<File | null>(null);
  const [localContract, setLocalContract] = useState<ContractWithClient | null>(null);
  const [form, setForm] = useState({
    contract_number: '',
    client_id: '',
    start_date: '',
    end_date: '',
    total_value: '',
    cost_center: '',
    status: 'ativo',
    notes: '',
  });

  useEffect(() => {
    if (!contract) {
      setLocalContract(null);
      return;
    }
    setLocalContract(contract);
    setTab('contrato');
    setContractFile(null);
    setError('');
    setForm({
      contract_number: contract.contract_number,
      client_id: contract.client_id,
      start_date: contract.start_date,
      end_date: contract.end_date,
      total_value: contract.total_value.toString(),
      cost_center: contract.cost_center ?? '',
      status: contract.status,
      notes: contract.notes ?? '',
    });
  }, [contract]);

  if (!open || !contract) return null;

  const display = localContract ?? contract;

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  async function handleViewContractPdf() {
    if (!display.attachment_url) return;
    const url = await getSignedDocumentUrl(display.attachment_url);
    if (url) window.open(url, '_blank');
  }

  async function handleSaveContract() {
    if (!canEdit) return;
    if (!form.contract_number.trim()) { setError('Número do contrato é obrigatório.'); return; }
    if (!form.client_id) { setError('Selecione o cliente.'); return; }
    if (!form.start_date || !form.end_date) { setError('Datas de vigência são obrigatórias.'); return; }
    const value = parseFloat(form.total_value);
    if (isNaN(value) || value <= 0) { setError('Valor do contrato deve ser positivo.'); return; }

    setSaving(true);
    setError('');

    let attachmentUrl = display.attachment_url ?? null;
    if (contractFile) {
      const upload = await uploadContractDocument(display.id, contractFile, 'contract');
      if ('error' in upload) {
        setError(upload.error);
        setSaving(false);
        return;
      }
      attachmentUrl = upload.path;
    }

    const payload = {
      contract_number: form.contract_number,
      client_id: form.client_id,
      start_date: form.start_date,
      end_date: form.end_date,
      total_value: value,
      cost_center: form.cost_center,
      status: form.status as ContractStatus,
      notes: form.notes,
      attachment_url: attachmentUrl,
      updated_at: new Date().toISOString(),
    };

    const { error: e } = await supabase.from('contracts').update(payload).eq('id', display.id);
    setSaving(false);
    if (e) {
      setError(e.message.includes('unique') ? 'Número de contrato já existe.' : 'Erro ao salvar contrato.');
      return;
    }

    setLocalContract((prev) => prev ? { ...prev, ...payload, total_value: value } : prev);
    setContractFile(null);
    onUpdated();
  }

  function handleCommittedChange(value: number) {
    setLocalContract((prev) => prev ? { ...prev, committed_value: value } : prev);
    onUpdated();
  }

  const saldoContrato = display.total_value - display.committed_value;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Contrato ${display.contract_number}`}
      size="2xl"
    >
      {/* Resumo financeiro */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 text-center">
          <p className="text-[10px] uppercase text-slate-500 font-semibold">Contratado</p>
          <p className="text-sm font-bold text-slate-800">{formatCurrency(display.total_value)}</p>
        </div>
        <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 text-center">
          <p className="text-[10px] uppercase text-amber-600 font-semibold">Empenhado</p>
          <p className="text-sm font-bold text-amber-700">{formatCurrency(display.committed_value)}</p>
        </div>
        <div className="bg-gray-50 border border-gray-100 rounded-xl p-3 text-center">
          <p className="text-[10px] uppercase text-gray-500 font-semibold">Saldo</p>
          <p className={`text-sm font-bold ${saldoContrato < 0 ? 'text-red-600' : 'text-gray-800'}`}>{formatCurrency(saldoContrato)}</p>
        </div>
      </div>

      {/* Abas */}
      <div className="flex border-b border-gray-200 mb-4">
        <button
          type="button"
          onClick={() => setTab('contrato')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            tab === 'contrato' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Contrato
        </button>
        <button
          type="button"
          onClick={() => setTab('empenhos')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            tab === 'empenhos' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Empenhos
        </button>
      </div>

      {tab === 'contrato' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Número do Contrato *</label>
              <input
                value={form.contract_number}
                onChange={f('contract_number')}
                className="form-input"
                disabled={!canEdit}
              />
            </div>
            <div>
              <label className="form-label">Cliente *</label>
              {canEdit ? (
                <select value={form.client_id} onChange={f('client_id')} className="form-select">
                  <option value="">Selecione...</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
                </select>
              ) : (
                <input value={display.clients?.razao_social ?? ''} className="form-input bg-gray-50" disabled />
              )}
            </div>
            <div>
              <label className="form-label">Data de Início *</label>
              <input type="date" value={form.start_date} onChange={f('start_date')} className="form-input" disabled={!canEdit} />
            </div>
            <div>
              <label className="form-label">Data de Término *</label>
              <input type="date" value={form.end_date} onChange={f('end_date')} className="form-input" disabled={!canEdit} />
            </div>
            <div>
              <label className="form-label">Valor Total (R$) *</label>
              <input type="number" min="0" step="0.01" value={form.total_value} onChange={f('total_value')} className="form-input" disabled={!canEdit} />
            </div>
            <div>
              <label className="form-label">Centro de Custo</label>
              <input value={form.cost_center} onChange={f('cost_center')} className="form-input" disabled={!canEdit} />
            </div>
            <div>
              <label className="form-label">Status</label>
              {canEdit ? (
                <select value={form.status} onChange={f('status')} className="form-select">
                  <option value="ativo">Ativo</option>
                  <option value="suspenso">Suspenso</option>
                  <option value="em_renovacao">Em Renovação</option>
                  <option value="encerrado">Encerrado</option>
                </select>
              ) : (
                <input value={CONTRACT_STATUS_LABELS[display.status] ?? display.status} className="form-input bg-gray-50" disabled />
              )}
            </div>
            <div className="col-span-2">
              <label className="form-label">Observações</label>
              <textarea value={form.notes} onChange={f('notes')} className="form-input min-h-[80px] resize-none" disabled={!canEdit} />
            </div>
            <div className="col-span-2">
              <PdfUploadField
                label="Anexar PDF do Contrato"
                optional
                file={contractFile}
                existingPath={display.attachment_url}
                onFileChange={setContractFile}
                onViewExisting={display.attachment_url ? handleViewContractPdf : undefined}
                disabled={!canEdit}
              />
            </div>
          </div>

          {!canEdit && (
            <p className="text-xs text-gray-400">
              Vigência: {formatDate(display.start_date)} — {formatDate(display.end_date)}
            </p>
          )}

          {error && <p className="text-red-600 text-sm bg-red-50 px-3 py-2 rounded-lg">{error}</p>}

          {canEdit && (
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={onClose} className="btn-secondary">Fechar</button>
              <button onClick={handleSaveContract} disabled={saving} className="btn-primary">
                {saving ? <><Loader2 size={15} className="animate-spin" /> Salvando...</> : <><Save size={15} /> Salvar Contrato</>}
              </button>
            </div>
          )}
        </div>
      ) : (
        <EmpenhosTab
          contract={display}
          canEdit={canEdit}
          onCommittedChange={handleCommittedChange}
        />
      )}
    </Modal>
  );
}
