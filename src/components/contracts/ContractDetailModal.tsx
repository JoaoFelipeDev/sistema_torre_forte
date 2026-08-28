import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Client, ClientSummary, Contract, ContractStatus } from '../../types';
import { CONTRACT_STATUS_LABELS, addMonthsToDateInput, CONTRACT_DURATION_OPTIONS, formatCurrency, formatDate } from '../../lib/utils';
import Modal from '../Modal';
import ContractAttachmentsPanel from './ContractAttachmentsPanel';
import EmpenhosTab from './EmpenhosTab';
import BlockOverdraftField, { BlockOverdraftBadge } from './BlockOverdraftField';
import CurrencyInput from '../ui/CurrencyInput';
import IntegerInput from '../ui/IntegerInput';
import PercentInput from '../ui/PercentInput';
import LedgerExportControls from '../financial/LedgerExportControls';
import {
  CONTRACT_OBJECTIVE_OPTIONS,
  contractObjectiveLabel,
  type ContractObjective,
} from '../../lib/contract-objective';
import { getContractFinancials } from '../../lib/finance';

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
  const [localContract, setLocalContract] = useState<ContractWithClient | null>(null);
  const [durationMonths, setDurationMonths] = useState(0);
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
    parts_discount_percent: '0',
    services_discount_percent: '0',
    tax_withholding: false,
    contract_objective: 'servico' as ContractObjective,
    objective_description: '',
  });

  useEffect(() => {
    if (!contract) {
      setLocalContract(null);
      return;
    }
    setLocalContract(contract);
    setTab('contrato');
    setError('');
    setDurationMonths(0);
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
      parts_discount_percent: String(contract.parts_discount_percent ?? contract.contractual_discount_percent ?? 0),
      services_discount_percent: String(contract.services_discount_percent ?? contract.contractual_discount_percent ?? 0),
      tax_withholding: contract.tax_withholding === true,
      contract_objective: (contract.contract_objective ?? 'servico') as ContractObjective,
      objective_description: contract.objective_description ?? '',
    });
  }, [contract]);

  if (!open || !contract) return null;

  const display = localContract ?? contract;

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  async function handleSaveContract() {
    if (!canEdit) return;
    if (!form.contract_number.trim()) { setError('Número do contrato é obrigatório.'); return; }
    if (!form.client_id) { setError('Selecione o cliente.'); return; }
    if (!form.start_date || !form.end_date) { setError('Datas de vigência são obrigatórias.'); return; }
    const value = parseFloat(form.total_value);
    if (isNaN(value) || value <= 0) { setError('Valor do contrato deve ser positivo.'); return; }
    const paymentTerm = parseInt(form.payment_term_days, 10);
    const partsDisc = parseFloat(form.parts_discount_percent);
    const servicesDisc = parseFloat(form.services_discount_percent);
    if (isNaN(paymentTerm) || paymentTerm < 0) { setError('Prazo de recebimento (dias) inválido.'); return; }
    if (isNaN(partsDisc) || partsDisc < 0 || partsDisc > 100) { setError('Desconto de peças deve estar entre 0 e 100%.'); return; }
    if (isNaN(servicesDisc) || servicesDisc < 0 || servicesDisc > 100) { setError('Desconto de serviços deve estar entre 0 e 100%.'); return; }

    setSaving(true);
    setError('');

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
      parts_discount_percent: partsDisc,
      services_discount_percent: servicesDisc,
      contractual_discount_percent: 0,
      tax_withholding: form.tax_withholding,
      contract_objective: form.contract_objective,
      objective_description: form.objective_description.trim() || null,
      updated_at: new Date().toISOString(),
    };

    const { error: e } = await supabase.from('contracts').update(payload).eq('id', display.id);
    setSaving(false);
    if (e) {
      setError(e.message.includes('unique') ? 'Número de contrato já existe.' : 'Erro ao salvar contrato.');
      return;
    }

    setLocalContract((prev) => prev ? { ...prev, ...payload, total_value: value } : prev);
    onUpdated();
  }

  function handleCommittedChange(value: number) {
    setLocalContract((prev) => prev ? { ...prev, committed_value: value } : prev);
    onUpdated();
  }

  const financials = getContractFinancials(display);
  const saldoContrato = financials.contractRemaining;
  const saldoExecucao = financials.executionBalance;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Contrato ${display.contract_number}`}
      size="2xl"
    >
      {/* Resumo financeiro */}
      <div className="grid grid-cols-3 gap-2 mb-2">
        <div className="fin-tile text-center">
          <p className="fin-tile-label">Contratado</p>
          <p className="fin-tile-value">{formatCurrency(display.total_value)}</p>
        </div>
        <div className="fin-tile fin-tile-amber text-center">
          <p className="fin-tile-label">Empenhado</p>
          <p className="fin-tile-value" data-testid="contract-empenhado">{formatCurrency(display.committed_value)}</p>
        </div>
        <div className="fin-tile fin-tile-info text-center">
          <p className="fin-tile-label">Executado</p>
          <p className="fin-tile-value" data-testid="contract-executado">{formatCurrency(display.executed_value)}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-4">
        <div className={`fin-tile text-center ${saldoContrato < 0 ? 'fin-tile-danger' : ''}`}>
          <p className="fin-tile-label">Saldo do Contrato</p>
          <p className="text-[10px] text-steel-500">Contratado − Executado</p>
          <p
            className={`fin-tile-value mt-0.5 ${saldoContrato < 0 ? 'text-red-400' : 'text-signal-green-600'}`}
            data-testid="contract-saldo"
          >
            {formatCurrency(saldoContrato)}
          </p>
        </div>
        <div className={`fin-tile text-center ${saldoExecucao < 0 ? 'fin-tile-danger' : 'fin-tile-success'}`}>
          <p className="fin-tile-label">Saldo p/ Execução</p>
          <p className="text-[10px] text-steel-500">Empenhado − Executado</p>
          <p
            className="fin-tile-value mt-0.5"
            data-testid="contract-saldo-execucao"
          >
            {formatCurrency(saldoExecucao)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <BlockOverdraftBadge blockOverdraft={display.block_overdraft} />
        <span className="badge bg-brass-500/15 text-brass-500">
          {contractObjectiveLabel(display.contract_objective)}
        </span>
        {display.objective_description && (
          <span className="text-xs text-steel-400">{display.objective_description}</span>
        )}
        {display.block_overdraft !== false ? (
          <span className="text-xs text-steel-500">Estouro de saldo bloqueado na aprovação</span>
        ) : (
          <span className="text-xs text-accent-orange">Estouro de saldo permitido (somente alerta)</span>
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
              <input
                type="date"
                value={form.start_date}
                onChange={(e) => {
                  const start = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    start_date: start,
                    end_date: durationMonths > 0 ? addMonthsToDateInput(start, durationMonths) : prev.end_date,
                  }));
                }}
                className="form-input"
                disabled={!canEdit}
              />
            </div>
            <div>
              <label className="form-label">Duração</label>
              <select
                value={durationMonths}
                onChange={(e) => {
                  const months = Number(e.target.value);
                  setDurationMonths(months);
                  if (months > 0 && form.start_date) {
                    setForm((prev) => ({ ...prev, end_date: addMonthsToDateInput(form.start_date, months) }));
                  }
                }}
                className="form-select"
                disabled={!canEdit}
              >
                {CONTRACT_DURATION_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Data de Término *</label>
              <input
                type="date"
                value={form.end_date}
                onChange={(e) => {
                  setDurationMonths(0);
                  setForm((prev) => ({ ...prev, end_date: e.target.value }));
                }}
                className="form-input"
                disabled={!canEdit}
              />
            </div>
            <div>
              <label className="form-label">Valor Total (R$) *</label>
              <CurrencyInput
                value={parseFloat(form.total_value) || 0}
                onChange={(v) => setForm((prev) => ({ ...prev, total_value: String(v) }))}
                disabled={!canEdit}
              />
            </div>
            <div>
              <label className="form-label">Centro de Custo</label>
              <input value={form.cost_center} onChange={f('cost_center')} className="form-input" disabled={!canEdit} />
            </div>
            <div>
              <label className="form-label">Alvo do contrato *</label>
              {canEdit ? (
                <select value={form.contract_objective} onChange={f('contract_objective')} className="form-select">
                  {CONTRACT_OBJECTIVE_OPTIONS.map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              ) : (
                <input value={contractObjectiveLabel(form.contract_objective)} className="form-input bg-navy-800/50" disabled />
              )}
              <p className="text-[11px] text-steel-500 mt-1">Classificação para relatórios (serviço, material, misto).</p>
            </div>
            <div className="col-span-2">
              <label className="form-label">Objetivo do contrato</label>
              <input
                value={form.objective_description}
                onChange={f('objective_description')}
                className="form-input"
                placeholder="Ex.: Manutenção de aeronaves..."
                disabled={!canEdit}
              />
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
              <IntegerInput
                value={parseInt(form.payment_term_days, 10) || 0}
                onChange={(v) => setForm((prev) => ({ ...prev, payment_term_days: String(v) }))}
                disabled={!canEdit}
                min={0}
              />
              <p className="text-[11px] text-steel-500 mt-1">Prazo do contrato (ex.: Marinha 20 dias).</p>
            </div>
            <div>
              <label className="form-label">Desconto peças (%)</label>
              <PercentInput
                value={parseFloat(form.parts_discount_percent) || 0}
                onChange={(v) => setForm((prev) => ({ ...prev, parts_discount_percent: String(v) }))}
                disabled={!canEdit}
                min={0}
                max={100}
              />
              <p className="text-[11px] text-steel-500 mt-1">Aplicado em peças na cotação; a oficina não edita.</p>
            </div>
            <div>
              <label className="form-label">Desconto serviços / M.O. (%)</label>
              <PercentInput
                value={parseFloat(form.services_discount_percent) || 0}
                onChange={(v) => setForm((prev) => ({ ...prev, services_discount_percent: String(v) }))}
                disabled={!canEdit}
                min={0}
                max={100}
              />
              <p className="text-[11px] text-steel-500 mt-1">Aplicado em serviços e mão de obra na cotação.</p>
            </div>
            <div className="col-span-2">
              <label className="flex items-center gap-2 text-sm text-fog-200">
                <input
                  type="checkbox"
                  checked={form.tax_withholding}
                  disabled={!canEdit}
                  onChange={(e) => setForm((prev) => ({ ...prev, tax_withholding: e.target.checked }))}
                />
                Destinatário retém impostos federais (IR, PIS etc.)
              </label>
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
              <ContractAttachmentsPanel
                contractId={display.id}
                canUpload={canEdit}
                canDelete={canEdit}
                legacyAttachmentUrl={display.attachment_url}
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
