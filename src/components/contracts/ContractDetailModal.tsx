import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { uploadContractDocument, getSignedDocumentUrl } from '../../lib/storage';
import { Client, ClientSummary, Contract, ContractStatus } from '../../types';
import { CONTRACT_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';
import Modal from '../Modal';
import PdfUploadField from './PdfUploadField';
import EmpenhosTab from './EmpenhosTab';
import BlockOverdraftField, { BlockOverdraftBadge } from './BlockOverdraftField';
import LedgerExportControls from '../financial/LedgerExportControls';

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
    block_overdraft: true,
    payment_term_days: '30',
    credenciado_payment_buffer_days: '25',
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
      block_overdraft: contract.block_overdraft !== false,
      payment_term_days: String(contract.payment_term_days ?? 30),
      credenciado_payment_buffer_days: String(contract.credenciado_payment_buffer_days ?? 25),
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
    const paymentTerm = parseInt(form.payment_term_days, 10);
    const bufferDays = parseInt(form.credenciado_payment_buffer_days, 10);
    if (isNaN(paymentTerm) || paymentTerm < 0) { setError('Prazo de recebimento (dias) inválido.'); return; }
    if (isNaN(bufferDays) || bufferDays < 0) { setError('Margem para credenciado (dias) inválida.'); return; }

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
      block_overdraft: form.block_overdraft,
      payment_term_days: paymentTerm,
      credenciado_payment_buffer_days: bufferDays,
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
        <div className="fin-tile text-center">
          <p className="fin-tile-label">Contratado</p>
          <p className="fin-tile-value">{formatCurrency(display.total_value)}</p>
        </div>
        <div className="fin-tile fin-tile-amber text-center">
          <p className="fin-tile-label">Empenhado</p>
          <p className="fin-tile-value" data-testid="contract-empenhado">{formatCurrency(display.committed_value)}</p>
        </div>
        <div className="fin-tile text-center">
          <p className="fin-tile-label">Saldo</p>
          <p
            className={`fin-tile-value ${saldoContrato < 0 ? 'text-red-400' : 'text-signal-green-600'}`}
            data-testid="contract-saldo"
          >
            {formatCurrency(saldoContrato)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <BlockOverdraftBadge blockOverdraft={display.block_overdraft} />
        {display.block_overdraft !== false ? (
          <span className="text-xs text-steel-500">Estouro de saldo bloqueado na aprovação</span>
        ) : (
          <span className="text-xs text-amber-300/90">Estouro de saldo permitido (somente alerta)</span>
        )}
      </div>

      <LedgerExportControls
        contractId={display.id}
        contractNumber={display.contract_number}
        clientName={display.clients?.razao_social}
        compact
      />

      {/* Abas */}
      <div className="flex border-b border-steel-600/25 mb-4">
        <button
          type="button"
          onClick={() => setTab('contrato')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            tab === 'contrato' ? 'border-brass-500 text-brass-500' : 'border-transparent text-steel-400 hover:text-fog-200'
          }`}
        >
          Contrato
        </button>
        <button
          type="button"
          onClick={() => setTab('empenhos')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            tab === 'empenhos' ? 'border-brass-500 text-brass-500' : 'border-transparent text-steel-400 hover:text-fog-200'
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
                <input value={display.clients?.razao_social ?? ''} className="form-input bg-navy-800/50" disabled />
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
                <input value={CONTRACT_STATUS_LABELS[display.status] ?? display.status} className="form-input bg-navy-800/50" disabled />
              )}
            </div>
            <div>
              <label className="form-label">Prazo de recebimento (dias) *</label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.payment_term_days}
                onChange={f('payment_term_days')}
                className="form-input"
                disabled={!canEdit}
              />
              <p className="text-[11px] text-steel-500 mt-1">Prazo do contrato (ex.: Marinha 20 dias).</p>
            </div>
            <div>
              <label className="form-label">Margem credenciado (dias)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.credenciado_payment_buffer_days}
                onChange={f('credenciado_payment_buffer_days')}
                className="form-input"
                disabled={!canEdit}
              />
              <p className="text-[11px] text-steel-500 mt-1">
                Previsão de pgto ao credenciado = prazo + margem (
                {Number(form.payment_term_days || 0) + Number(form.credenciado_payment_buffer_days || 0)} dias após faturar).
              </p>
            </div>
            <div className="col-span-2">
              <BlockOverdraftField
                id={`block-overdraft-${display.id}`}
                checked={form.block_overdraft}
                onChange={(block_overdraft) => setForm((prev) => ({ ...prev, block_overdraft }))}
                disabled={!canEdit}
              />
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
            <p className="text-xs text-steel-500">
              Vigência: {formatDate(display.start_date)} — {formatDate(display.end_date)}
            </p>
          )}

          {error && <p className="form-error">{error}</p>}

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
