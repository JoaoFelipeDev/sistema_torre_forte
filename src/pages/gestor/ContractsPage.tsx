import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Download, Edit2, ExternalLink, Loader2, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Client, ClientSummary, Contract, ContractStatus } from '../../types';
import Modal from '../../components/Modal';
import ContractDetailModal from '../../components/contracts/ContractDetailModal';
import ContractAttachmentsPanel from '../../components/contracts/ContractAttachmentsPanel';
import BlockOverdraftField, { BlockOverdraftBadge } from '../../components/contracts/BlockOverdraftField';
import CurrencyInput from '../../components/ui/CurrencyInput';
import IntegerInput from '../../components/ui/IntegerInput';
import PercentInput from '../../components/ui/PercentInput';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn, ExportSummaryItem } from '../../lib/export';
import { CONTRACT_STATUS_LABELS, addMonthsToDateInput, CONTRACT_DURATION_OPTIONS, formatCurrency, formatDate } from '../../lib/utils';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getContractDeleteErrorMessage } from '../../lib/toast';
import { consumeOpenContractId, OPEN_TARGET_EVENT } from '../../contexts/NavigationContext';
import {
  CONTRACT_OBJECTIVE_OPTIONS,
  contractObjectiveLabel,
  countByContractObjective,
  type ContractObjective,
} from '../../lib/contract-objective';

interface ContractWithClient extends Contract {
  clients: Client;
}

export default function ContractsPage() {
  const { profile } = useAuth();
  const { confirm } = useConfirm();
  const canEdit = profile?.role === 'gestor';
  const [contracts, setContracts] = useState<ContractWithClient[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [search, setSearch] = useState('');
  const [objectiveFilter, setObjectiveFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selected, setSelected] = useState<ContractWithClient | null>(null);
  const [editing, setEditing] = useState<ContractWithClient | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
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

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (loading) return;
    const openId = consumeOpenContractId();
    if (!openId) return;
    const found = contracts.find((c) => c.id === openId);
    if (found) openDetail(found);
  }, [loading, contracts]);

  useEffect(() => {
    function onOpenTarget(e: Event) {
      const detail = (e as CustomEvent<{ kind?: string; id?: string }>).detail;
      if (detail?.kind !== 'contract' || !detail.id) return;
      sessionStorage.removeItem('torre_forte_open_contract');
      const found = contracts.find((c) => c.id === detail.id);
      if (found) openDetail(found);
    }
    window.addEventListener(OPEN_TARGET_EVENT, onOpenTarget);
    return () => window.removeEventListener(OPEN_TARGET_EVENT, onOpenTarget);
  }, [contracts]);

  async function loadData() {
    setLoading(true);
    const [c, cl] = await Promise.all([
      supabase.from('contracts').select('*, clients(*)').order('created_at', { ascending: false }),
      supabase.from('clients').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
    ]);
    setContracts(c.data as ContractWithClient[] ?? []);
    setClients(cl.data as ClientSummary[] ?? []);
    setLoading(false);
  }

  function openCreate() {
    setEditing(null);
    setForm({
      contract_number: '', client_id: '', start_date: '', end_date: '', total_value: '',
      cost_center: '', status: 'ativo', notes: '', block_overdraft: true,
      payment_term_days: '30', parts_discount_percent: '0', services_discount_percent: '0', tax_withholding: false,
      contract_objective: 'servico', objective_description: '',
    });
    setError('');
    setDurationMonths(0);
    setModalOpen(true);
  }

  function openDetail(c: ContractWithClient) {
    setSelected(c);
    setDetailOpen(true);
  }

  function openEdit(c: ContractWithClient) {
    setEditing(c);
    setForm({
      contract_number: c.contract_number,
      client_id: c.client_id,
      start_date: c.start_date,
      end_date: c.end_date,
      total_value: c.total_value.toString(),
      cost_center: c.cost_center ?? '',
      status: c.status,
      notes: c.notes ?? '',
      block_overdraft: c.block_overdraft !== false,
      payment_term_days: String(c.payment_term_days ?? 30),
      parts_discount_percent: String(c.parts_discount_percent ?? c.contractual_discount_percent ?? 0),
      services_discount_percent: String(c.services_discount_percent ?? c.contractual_discount_percent ?? 0),
      tax_withholding: c.tax_withholding === true,
      contract_objective: (c.contract_objective ?? 'servico') as ContractObjective,
      objective_description: c.objective_description ?? '',
    });
    setDurationMonths(0);
    setError('');
    setModalOpen(true);
  }

  async function handleSave() {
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

    if (editing) {
      const { error: e } = await supabase.from('contracts').update(payload).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar contrato.'); setSaving(false); return; }
      toast.success('Contrato atualizado.');
    } else {
      const { data, error: e } = await supabase.from('contracts').insert({
        ...payload,
        committed_value: 0,
        executed_value: 0,
        invoiced_value: 0,
        paid_value: 0,
      }).select('*, clients(*)').single();
      if (e) { setError(e.message.includes('unique') ? 'Número de contrato já existe.' : 'Erro ao criar contrato.'); setSaving(false); return; }
      setEditing(data as ContractWithClient);
      toast.success('Contrato criado. Anexe os documentos abaixo.');
      setSaving(false);
      loadData();
      return;
    }
    setSaving(false);
    setModalOpen(false);
    loadData();
  }

  async function handleDelete(id: string) {
    const ok = await confirm({
      title: 'Excluir contrato',
      description: 'Esta ação não pode ser desfeita. Contratos com ordens de serviço ou movimentações financeiras não podem ser excluídos.',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('contracts').delete().eq('id', id);
    if (error) {
      toast.error(getContractDeleteErrorMessage(error));
      return;
    }
    toast.success('Contrato excluído.');
    loadData();
  }

  const filtered = contracts.filter(
    (c) => {
      const matchSearch =
        c.contract_number.toLowerCase().includes(search.toLowerCase()) ||
        c.clients?.razao_social?.toLowerCase().includes(search.toLowerCase()) ||
        (c.objective_description ?? '').toLowerCase().includes(search.toLowerCase());
      const matchObjective = objectiveFilter
        ? (c.contract_objective ?? 'servico') === objectiveFilter
        : true;
      return matchSearch && matchObjective;
    },
  );

  const activeObjectiveCounts = useMemo(
    () => countByContractObjective(filtered, 'ativo'),
    [filtered],
  );

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const exportColumns: ExportColumn[] = [
    { key: 'contract_number', label: 'Número' },
    { key: 'client', label: 'Cliente' },
    { key: 'objective', label: 'Alvo' },
    { key: 'objective_detail', label: 'Objetivo (detalhe)' },
    { key: 'start_date', label: 'Início' },
    { key: 'end_date', label: 'Término' },
    { key: 'total_value', label: 'Contratado', currency: true },
    { key: 'committed_value', label: 'Empenhado', currency: true },
    { key: 'executed_value', label: 'Executado', currency: true },
    { key: 'balance', label: 'Saldo', currency: true },
    { key: 'status', label: 'Status' },
  ];

  const exportRows = filtered.map((c) => ({
    contract_number: c.contract_number,
    client: c.clients?.razao_social ?? '-',
    objective: contractObjectiveLabel(c.contract_objective),
    objective_detail: c.objective_description ?? '',
    start_date: formatDate(c.start_date),
    end_date: formatDate(c.end_date),
    total_value: c.total_value,
    committed_value: c.committed_value,
    executed_value: c.executed_value,
    balance: c.total_value - c.executed_value,
    status: CONTRACT_STATUS_LABELS[c.status] ?? c.status,
  }));

  const exportSummary: ExportSummaryItem[] = [
    { label: 'Contratos', value: String(exportRows.length) },
    { label: 'Ativos — serviço', value: String(activeObjectiveCounts.servico) },
    { label: 'Ativos — material', value: String(activeObjectiveCounts.material) },
    { label: 'Ativos — misto', value: String(activeObjectiveCounts.misto) },
    { label: 'Total Contratado', value: formatCurrency(filtered.reduce((s, c) => s + c.total_value, 0)) },
    { label: 'Total Executado', value: formatCurrency(filtered.reduce((s, c) => s + c.executed_value, 0)) },
  ];

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Contratos</h1>
          <p className="text-steel-400 text-sm mt-0.5">Controle financeiro contratual</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          {canEdit && (
            <button onClick={openCreate} className="btn-primary">
              <Plus size={16} /> Novo Contrato
            </button>
          )}
        </div>
      </div>

      <div className="card p-4 space-y-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-input pl-9"
            placeholder="Buscar por número, cliente ou objetivo..."
          />
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <select
            value={objectiveFilter}
            onChange={(e) => setObjectiveFilter(e.target.value)}
            className="form-select sm:w-56"
          >
            <option value="">Todos os alvos</option>
            {CONTRACT_OBJECTIVE_OPTIONS.map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="badge bg-navy-800 text-steel-300">
              {activeObjectiveCounts.servico} serviço
            </span>
            <span className="badge bg-navy-800 text-steel-300">
              {activeObjectiveCounts.material} material
            </span>
            <span className="badge bg-navy-800 text-steel-300">
              {activeObjectiveCounts.misto} misto
            </span>
            {activeObjectiveCounts.outro > 0 && (
              <span className="badge bg-navy-800 text-steel-300">
                {activeObjectiveCounts.outro} outro
              </span>
            )}
            <span className="text-steel-500 self-center">(contratos ativos na lista filtrada)</span>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="card flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-brass-500" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="card py-12 text-center text-steel-500 text-sm">
            {search ? 'Nenhum contrato encontrado para sua busca.' : 'Nenhum contrato cadastrado ainda.'}
          </div>
        ) : (
          filtered.map((c) => {
            // saldo_contrato = contratado − executado (teto real do contrato)
            // saldo_execucao = empenhado − executado (pool para serviços)
            const saldoContrato  = c.total_value - c.executed_value;
            const saldoExecucao  = c.committed_value - c.executed_value;
            const execOverflow   = c.executed_value > c.committed_value;
            const pctEmpenhado   = c.total_value > 0 ? Math.min(100, (c.committed_value / c.total_value) * 100) : 0;
            const pctExecutado   = c.committed_value > 0 ? Math.min(100, (c.executed_value / c.committed_value) * 100) : 0;
            const pctContratoUsado = c.total_value > 0 ? Math.min(100, (c.executed_value / c.total_value) * 100) : 0;
            const isAlert = pctContratoUsado > 85 || execOverflow;

            return (
              <div
                key={c.id}
                className={`card p-5 cursor-pointer hover:shadow-md transition-shadow ${execOverflow ? 'ring-2 ring-signal-red-600/50' : ''}`}
                onClick={() => openDetail(c)}
              >
                {/* Overflow alert */}
                {execOverflow && (
                  <div className="flex items-center gap-2 fin-tile fin-tile-danger rounded-lg px-3 py-2 mb-4">
                    <ShieldAlert size={14} className="text-red-500 flex-shrink-0" />
                    <p className="text-xs font-semibold text-red-600">
                      Executado ultrapassa o empenhado — cadastre nova NE para continuar
                    </p>
                  </div>
                )}

                {/* Header */}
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
                      onClick={() => openDetail(c)}
                      className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"
                      title="Abrir contrato"
                    >
                      <ExternalLink size={15} />
                    </button>
                    {canEdit && (
                      <>
                        <button onClick={() => openEdit(c)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"><Edit2 size={15} /></button>
                        <button onClick={() => handleDelete(c.id)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors"><Trash2 size={15} /></button>
                      </>
                    )}
                  </div>
                </div>

                {/* Flow: Contratado → Empenhado → Executado */}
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

                {/* Progress bars */}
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
          })
        )}
      </div>

      <ContractDetailModal
        open={detailOpen}
        onClose={() => { setDetailOpen(false); setSelected(null); }}
        contract={selected}
        clients={clients}
        canEdit={canEdit}
        onUpdated={loadData}
      />

      {canEdit && (
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Contrato' : 'Novo Contrato'} size={editing ? 'xl' : 'lg'}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Número do Contrato *</label>
              <input value={form.contract_number} onChange={f('contract_number')} className="form-input" placeholder="CTR-2024-001" />
            </div>
            <div>
              <label className="form-label">Cliente *</label>
              <select value={form.client_id} onChange={f('client_id')} className="form-select">
                <option value="">Selecione...</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
              </select>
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
              />
            </div>
            <div>
              <label className="form-label">Valor Total (R$) *</label>
              <CurrencyInput
                value={parseFloat(form.total_value) || 0}
                onChange={(v) => setForm((prev) => ({ ...prev, total_value: String(v) }))}
                placeholder="R$ 0,00"
              />
            </div>
            <div>
              <label className="form-label">Centro de Custo</label>
              <input value={form.cost_center} onChange={f('cost_center')} className="form-input" placeholder="CC-001" />
            </div>
            <div>
              <label className="form-label">Alvo do contrato *</label>
              <select
                value={form.contract_objective}
                onChange={f('contract_objective')}
                className="form-select"
              >
                {CONTRACT_OBJECTIVE_OPTIONS.map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <p className="text-[11px] text-steel-500 mt-1">Usado nos relatórios para agrupar serviço, material etc.</p>
            </div>
            <div className="col-span-2">
              <label className="form-label">Objetivo do contrato</label>
              <input
                value={form.objective_description}
                onChange={f('objective_description')}
                className="form-input"
                placeholder="Ex.: Manutenção de aeronaves, fornecimento de peças náuticas..."
              />
            </div>
            <div>
              <label className="form-label">Status</label>
              <select value={form.status} onChange={f('status')} className="form-select">
                <option value="ativo">Ativo</option>
                <option value="suspenso">Suspenso</option>
                <option value="em_renovacao">Em Renovação</option>
                <option value="encerrado">Encerrado</option>
              </select>
            </div>
            <div>
              <label className="form-label">Prazo de recebimento (dias) *</label>
              <IntegerInput
                value={parseInt(form.payment_term_days, 10) || 0}
                onChange={(v) => setForm((prev) => ({ ...prev, payment_term_days: String(v) }))}
                placeholder="20"
                min={0}
              />
              <p className="text-[11px] text-steel-500 mt-1">Prazo do contrato para o cliente pagar (ex.: Marinha 20 dias).</p>
            </div>
            <div>
              <label className="form-label">Desconto peças (%)</label>
              <PercentInput
                value={parseFloat(form.parts_discount_percent) || 0}
                onChange={(v) => setForm((prev) => ({ ...prev, parts_discount_percent: String(v) }))}
                min={0}
                max={100}
              />
              <p className="text-[11px] text-steel-500 mt-1">Aplicado automaticamente em peças na cotação; a oficina não edita.</p>
            </div>
            <div>
              <label className="form-label">Desconto serviços / M.O. (%)</label>
              <PercentInput
                value={parseFloat(form.services_discount_percent) || 0}
                onChange={(v) => setForm((prev) => ({ ...prev, services_discount_percent: String(v) }))}
                min={0}
                max={100}
              />
              <p className="text-[11px] text-steel-500 mt-1">Aplicado em serviços e mão de obra na cotação; a oficina não altera.</p>
            </div>
            <div className="sm:col-span-2">
              <label className="flex items-center gap-2 text-sm text-fog-200">
                <input
                  type="checkbox"
                  checked={form.tax_withholding}
                  onChange={(e) => setForm((prev) => ({ ...prev, tax_withholding: e.target.checked }))}
                />
                Destinatário retém impostos federais (IR, PIS etc.) — aviso na NF da oficina
              </label>
            </div>
            <div className="col-span-2">
              <BlockOverdraftField
                id={editing ? `block-overdraft-edit-${editing.id}` : 'block-overdraft-create'}
                checked={form.block_overdraft}
                onChange={(block_overdraft) => setForm((prev) => ({ ...prev, block_overdraft }))}
              />
            </div>
            <div className="col-span-2">
              <label className="form-label">Observações</label>
              <textarea value={form.notes} onChange={f('notes')} className="form-input min-h-[80px] resize-none" />
            </div>
          </div>
          {editing && (
            <div className="border-t border-steel-600/20 pt-4">
              <ContractAttachmentsPanel
                contractId={editing.id}
                canUpload
                canDelete
                legacyAttachmentUrl={editing.attachment_url}
              />
            </div>
          )}
          {!editing && (
            <p className="text-xs text-steel-500 bg-navy-800/40 rounded-lg px-3 py-2">
              Salve o contrato para anexar documentos (contrato assinado, aditivos, PDFs).
            </p>
          )}
          {error && <p className="form-error">{error}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? <><Loader2 size={15} className="animate-spin" /> Salvando...</> : 'Salvar'}
            </button>
          </div>
        </div>
      </Modal>
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Relatório de Contratos"
        subtitle="FleetManager - Gestão de Frotas"
        columns={exportColumns}
        rows={exportRows}
        filters={search ? { Busca: search } : {}}
        summary={exportSummary}
        filename="contratos"
      />
    </div>
  );
}
