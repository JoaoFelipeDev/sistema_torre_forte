import { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Download, Edit2, ExternalLink, Loader2, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Client, ClientSummary, Contract, ContractStatus } from '../../types';
import Modal from '../../components/Modal';
import ContractDetailModal from '../../components/contracts/ContractDetailModal';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn, ExportSummaryItem } from '../../lib/export';
import { CONTRACT_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';

interface ContractWithClient extends Contract {
  clients: Client;
}

export default function ContractsPage() {
  const { profile } = useAuth();
  const canEdit = profile?.role === 'gestor';
  const [contracts, setContracts] = useState<ContractWithClient[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selected, setSelected] = useState<ContractWithClient | null>(null);
  const [editing, setEditing] = useState<ContractWithClient | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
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

  useEffect(() => { loadData(); }, []);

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
    setForm({ contract_number: '', client_id: '', start_date: '', end_date: '', total_value: '', cost_center: '', status: 'ativo', notes: '' });
    setError('');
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
    });
    setError('');
    setModalOpen(true);
  }

  async function handleSave() {
    if (!form.contract_number.trim()) { setError('Número do contrato é obrigatório.'); return; }
    if (!form.client_id) { setError('Selecione o cliente.'); return; }
    if (!form.start_date || !form.end_date) { setError('Datas de vigência são obrigatórias.'); return; }
    const value = parseFloat(form.total_value);
    if (isNaN(value) || value <= 0) { setError('Valor do contrato deve ser positivo.'); return; }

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
      updated_at: new Date().toISOString(),
    };

    if (editing) {
      const { error: e } = await supabase.from('contracts').update(payload).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar contrato.'); setSaving(false); return; }
    } else {
      const { error: e } = await supabase.from('contracts').insert({ ...payload, committed_value: 0, executed_value: 0, invoiced_value: 0, paid_value: 0 });
      if (e) { setError(e.message.includes('unique') ? 'Número de contrato já existe.' : 'Erro ao criar contrato.'); setSaving(false); return; }
    }

    setSaving(false);
    setModalOpen(false);
    loadData();
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir este contrato?')) return;
    await supabase.from('contracts').delete().eq('id', id);
    loadData();
  }

  const filtered = contracts.filter(
    (c) =>
      c.contract_number.toLowerCase().includes(search.toLowerCase()) ||
      c.clients?.razao_social?.toLowerCase().includes(search.toLowerCase())
  );

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const exportColumns: ExportColumn[] = [
    { key: 'contract_number', label: 'Número' },
    { key: 'client', label: 'Cliente' },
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
    start_date: formatDate(c.start_date),
    end_date: formatDate(c.end_date),
    total_value: c.total_value,
    committed_value: c.committed_value,
    executed_value: c.executed_value,
    balance: c.committed_value - c.executed_value,
    status: CONTRACT_STATUS_LABELS[c.status] ?? c.status,
  }));

  const exportSummary: ExportSummaryItem[] = [
    { label: 'Contratos', value: String(exportRows.length) },
    { label: 'Total Contratado', value: formatCurrency(filtered.reduce((s, c) => s + c.total_value, 0)) },
    { label: 'Total Executado', value: formatCurrency(filtered.reduce((s, c) => s + c.executed_value, 0)) },
  ];

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Contratos</h1>
          <p className="text-gray-500 text-sm mt-0.5">Controle financeiro contratual</p>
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

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-input pl-9"
            placeholder="Buscar por número ou cliente..."
          />
        </div>
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="card flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-blue-600" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="card py-12 text-center text-gray-400 text-sm">
            {search ? 'Nenhum contrato encontrado para sua busca.' : 'Nenhum contrato cadastrado ainda.'}
          </div>
        ) : (
          filtered.map((c) => {
            // Correct financial logic:
            // saldo_contrato = total - committed  (empenho abate do contrato)
            // saldo_execucao = committed - executed (executado nunca > empenhado)
            const saldoContrato  = c.total_value - c.committed_value;
            const saldoExecucao  = c.committed_value - c.executed_value;
            const execOverflow   = c.executed_value > c.committed_value;
            const pctEmpenhado   = c.total_value > 0 ? Math.min(100, (c.committed_value / c.total_value) * 100) : 0;
            const pctExecutado   = c.committed_value > 0 ? Math.min(100, (c.executed_value / c.committed_value) * 100) : 0;
            const isAlert = pctEmpenhado > 85 || execOverflow;

            return (
              <div
                key={c.id}
                className={`card p-5 cursor-pointer hover:shadow-md transition-shadow ${execOverflow ? 'ring-2 ring-red-400' : ''}`}
                onClick={() => openDetail(c)}
              >
                {/* Overflow alert */}
                {execOverflow && (
                  <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4">
                    <ShieldAlert size={14} className="text-red-500 flex-shrink-0" />
                    <p className="text-xs font-semibold text-red-600">Executado ultrapassa o empenhado</p>
                  </div>
                )}

                {/* Header */}
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-mono text-sm text-blue-700 font-semibold">{c.contract_number}</span>
                      {isAlert && !execOverflow && <AlertCircle size={14} className="text-amber-500" />}
                      <span className={`badge ${c.status === 'ativo' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                        {CONTRACT_STATUS_LABELS[c.status]}
                      </span>
                    </div>
                    <p className="text-gray-900 font-medium">{c.clients?.razao_social}</p>
                    <p className="text-gray-500 text-xs mt-0.5">
                      {formatDate(c.start_date)} — {formatDate(c.end_date)}
                      {c.cost_center && ` · CC: ${c.cost_center}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      data-testid="open-contract-detail"
                      onClick={() => openDetail(c)}
                      className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-blue-600 transition-colors"
                      title="Abrir contrato"
                    >
                      <ExternalLink size={15} />
                    </button>
                    {canEdit && (
                      <>
                        <button onClick={() => openEdit(c)} className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-blue-600 transition-colors"><Edit2 size={15} /></button>
                        <button onClick={() => handleDelete(c.id)} className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-red-600 transition-colors"><Trash2 size={15} /></button>
                      </>
                    )}
                  </div>
                </div>

                {/* Flow: Contratado → Empenhado → Executado */}
                <div className="grid grid-cols-3 gap-2 mb-3">
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
                    <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold mb-0.5">Contratado</p>
                    <p className="text-sm font-bold text-slate-800">{formatCurrency(c.total_value)}</p>
                  </div>
                  <div className="relative bg-amber-50 border border-amber-100 rounded-xl p-3">
                    <span className="absolute -left-2 top-1/2 -translate-y-1/2 bg-white border border-gray-200 rounded-full w-4 h-4 flex items-center justify-center">
                      <ArrowRight size={8} className="text-gray-400" />
                    </span>
                    <p className="text-[10px] uppercase tracking-wide text-amber-600 font-semibold mb-0.5">Empenhado</p>
                    <p className="text-sm font-bold text-amber-700">{formatCurrency(c.committed_value)}</p>
                  </div>
                  <div className={`relative rounded-xl p-3 border ${execOverflow ? 'bg-red-50 border-red-200' : 'bg-blue-50 border-blue-100'}`}>
                    <span className="absolute -left-2 top-1/2 -translate-y-1/2 bg-white border border-gray-200 rounded-full w-4 h-4 flex items-center justify-center">
                      <ArrowRight size={8} className="text-gray-400" />
                    </span>
                    <p className={`text-[10px] uppercase tracking-wide font-semibold mb-0.5 ${execOverflow ? 'text-red-600' : 'text-blue-600'}`}>Executado</p>
                    <p className={`text-sm font-bold ${execOverflow ? 'text-red-700' : 'text-blue-700'}`}>{formatCurrency(c.executed_value)}</p>
                  </div>
                </div>

                {/* Saldos */}
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <div className={`rounded-xl p-3 border ${saldoContrato < 0 ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-100'}`}>
                    <p className="text-[10px] text-gray-500 font-semibold">Saldo do Contrato</p>
                    <p className="text-[10px] text-gray-400">Contratado − Empenhado</p>
                    <p className={`text-sm font-bold mt-0.5 ${saldoContrato < 0 ? 'text-red-600' : 'text-gray-800'}`}>{formatCurrency(saldoContrato)}</p>
                  </div>
                  <div className={`rounded-xl p-3 border ${saldoExecucao < 0 ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-100'}`}>
                    <p className="text-[10px] text-gray-500 font-semibold">Saldo p/ Execução</p>
                    <p className="text-[10px] text-gray-400">Empenhado − Executado</p>
                    <p className={`text-sm font-bold mt-0.5 ${saldoExecucao < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{formatCurrency(saldoExecucao)}</p>
                  </div>
                </div>

                {/* Optional invoiced/paid */}
                {(c.invoiced_value > 0 || c.paid_value > 0) && (
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    <div className="bg-teal-50 border border-teal-100 rounded-xl p-3">
                      <p className="text-[10px] text-teal-600 font-semibold">Faturado</p>
                      <p className="text-sm font-bold text-teal-700">{formatCurrency(c.invoiced_value)}</p>
                    </div>
                    <div className="bg-green-50 border border-green-100 rounded-xl p-3">
                      <p className="text-[10px] text-green-600 font-semibold">Pago</p>
                      <p className="text-sm font-bold text-green-700">{formatCurrency(c.paid_value)}</p>
                    </div>
                  </div>
                )}

                {/* Progress bars */}
                <div className="space-y-2">
                  <div>
                    <div className="flex justify-between text-[10px] text-gray-500 mb-1">
                      <span>Empenho sobre contrato</span>
                      <span className={pctEmpenhado > 85 ? 'text-red-500 font-semibold' : ''}>{pctEmpenhado.toFixed(1)}%</span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-1.5">
                      <div className={`h-1.5 rounded-full transition-all ${pctEmpenhado > 85 ? 'bg-red-500' : pctEmpenhado > 70 ? 'bg-amber-500' : 'bg-amber-400'}`} style={{ width: `${pctEmpenhado}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-gray-500 mb-1">
                      <span>Execução sobre empenho</span>
                      <span className={execOverflow ? 'text-red-500 font-semibold' : ''}>{Math.min(100, pctExecutado).toFixed(1)}%</span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-1.5">
                      <div className={`h-1.5 rounded-full transition-all ${execOverflow ? 'bg-red-500' : pctExecutado > 85 ? 'bg-amber-400' : 'bg-blue-500'}`} style={{ width: `${Math.min(100, pctExecutado)}%` }} />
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
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Contrato' : 'Novo Contrato'} size="lg">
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
              <input type="date" value={form.start_date} onChange={f('start_date')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Data de Término *</label>
              <input type="date" value={form.end_date} onChange={f('end_date')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Valor Total (R$) *</label>
              <input type="number" min="0" step="0.01" value={form.total_value} onChange={f('total_value')} className="form-input" placeholder="100000.00" />
            </div>
            <div>
              <label className="form-label">Centro de Custo</label>
              <input value={form.cost_center} onChange={f('cost_center')} className="form-input" placeholder="CC-001" />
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
            <div className="col-span-2">
              <label className="form-label">Observações</label>
              <textarea value={form.notes} onChange={f('notes')} className="form-input min-h-[80px] resize-none" />
            </div>
          </div>
          {error && <p className="text-red-600 text-sm bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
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
