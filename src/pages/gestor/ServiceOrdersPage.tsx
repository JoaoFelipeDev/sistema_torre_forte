import { useEffect, useState } from 'react';
import { Download, Edit2, Loader2, Plus, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { AssetType, ClientSummary, Contract, Credenciado, MaintenanceType, OsStatus, ServiceOrder, Vehicle, Vessel } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn, ExportSummaryItem } from '../../lib/export';
import { OS_STATUS_COLORS, OS_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';
import { useAuth } from '../../contexts/AuthContext';

type OSWithRels = ServiceOrder & {
  clients?: ClientSummary;
  credenciados?: Credenciado;
  vehicles?: Vehicle;
  vessels?: Vessel;
};

export default function ServiceOrdersPage() {
  const { user, profile } = useAuth();
  const [orders, setOrders] = useState<OSWithRels[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [credenciados, setCredenciados] = useState<Credenciado[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedOS, setSelectedOS] = useState<OSWithRels | null>(null);
  const [editing, setEditing] = useState<OSWithRels | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [filteredContracts, setFilteredContracts] = useState<Contract[]>([]);
  const [filteredVehicles, setFilteredVehicles] = useState<Vehicle[]>([]);
  const [filteredVessels, setFilteredVessels] = useState<Vessel[]>([]);
  const [form, setForm] = useState({
    client_id: '', contract_id: '', asset_type: 'veiculo', vehicle_id: '', vessel_id: '',
    credenciado_id: '', maintenance_type: 'corretiva', title: '', description: '',
    diagnosis: '', status: 'aberta', priority: 'normal', notes: '',
  });

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [os, cl, ct, v, ve, cr] = await Promise.all([
      supabase.from('service_orders').select('*, clients(razao_social), credenciados(razao_social), vehicles(plate, brand, model), vessels(name)').order('created_at', { ascending: false }),
      supabase.from('clients').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
      supabase.from('contracts').select('id, contract_number, client_id').eq('status', 'ativo'),
      supabase.from('vehicles').select('id, plate, brand, model, client_id'),
      supabase.from('vessels').select('id, name, client_id'),
      supabase.from('credenciados').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
    ]);
    setOrders(os.data as OSWithRels[] ?? []);
    setClients(cl.data as ClientSummary[] ?? []);
    setContracts(ct.data as Contract[] ?? []);
    setVehicles(v.data as Vehicle[] ?? []);
    setVessels(ve.data as Vessel[] ?? []);
    setCredenciados(cr.data as Credenciado[] ?? []);
    setLoading(false);
  }

  function handleClientChange(clientId: string) {
    setForm((prev) => ({ ...prev, client_id: clientId, contract_id: '', vehicle_id: '', vessel_id: '' }));
    setFilteredContracts(contracts.filter((c) => c.client_id === clientId));
    setFilteredVehicles(vehicles.filter((v) => v.client_id === clientId));
    setFilteredVessels(vessels.filter((v) => v.client_id === clientId));
  }

  function openCreate() {
    setEditing(null);
    setForm({ client_id: '', contract_id: '', asset_type: 'veiculo', vehicle_id: '', vessel_id: '', credenciado_id: '', maintenance_type: 'corretiva', title: '', description: '', diagnosis: '', status: 'aberta', priority: 'normal', notes: '' });
    setFilteredContracts([]);
    setFilteredVehicles([]);
    setFilteredVessels([]);
    setError('');
    setModalOpen(true);
  }

  function openEdit(os: OSWithRels) {
    setEditing(os);
    setForm({
      client_id: os.client_id, contract_id: os.contract_id, asset_type: os.asset_type,
      vehicle_id: os.vehicle_id ?? '', vessel_id: os.vessel_id ?? '', credenciado_id: os.credenciado_id ?? '',
      maintenance_type: os.maintenance_type, title: os.title, description: os.description ?? '',
      diagnosis: os.diagnosis ?? '', status: os.status, priority: os.priority, notes: os.notes ?? '',
    });
    setFilteredContracts(contracts.filter((c) => c.client_id === os.client_id));
    setFilteredVehicles(vehicles.filter((v) => v.client_id === os.client_id));
    setFilteredVessels(vessels.filter((v) => v.client_id === os.client_id));
    setError('');
    setModalOpen(true);
  }

  function openDetail(os: OSWithRels) { setSelectedOS(os); setDetailOpen(true); }

  async function handleSave() {
    if (!form.title.trim()) { setError('Título da OS é obrigatório.'); return; }
    if (!form.client_id) { setError('Selecione o cliente.'); return; }
    if (!form.contract_id) { setError('Selecione o contrato.'); return; }
    setSaving(true);
    setError('');

    const payload = {
      client_id: form.client_id, contract_id: form.contract_id, asset_type: form.asset_type as AssetType,
      vehicle_id: form.vehicle_id || null, vessel_id: form.vessel_id || null, credenciado_id: form.credenciado_id || null,
      maintenance_type: form.maintenance_type as MaintenanceType, title: form.title, description: form.description,
      diagnosis: form.diagnosis, status: form.status as OsStatus, priority: form.priority, notes: form.notes,
      updated_at: new Date().toISOString(),
    };

    if (editing) {
      const { error: e } = await supabase.from('service_orders').update(payload).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar OS.'); setSaving(false); return; }
    } else {
      const { error: e } = await supabase.from('service_orders').insert({ ...payload, created_by: user?.id });
      if (e) { setError('Erro ao criar OS.'); setSaving(false); return; }
    }

    setSaving(false);
    setModalOpen(false);
    loadData();
  }

  async function updateStatus(id: string, status: string) {
    await supabase.from('service_orders').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    loadData();
    if (selectedOS?.id === id) setSelectedOS((prev) => prev ? { ...prev, status: status as OsStatus } : null);
  }

  const filtered = orders.filter((o) => {
    const matchSearch = o.os_number.toLowerCase().includes(search.toLowerCase()) || o.title.toLowerCase().includes(search.toLowerCase()) || (o.clients?.razao_social ?? '').toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter ? o.status === statusFilter : true;
    return matchSearch && matchStatus;
  });

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const isGestor = profile?.role === 'gestor';

  const exportColumns: ExportColumn[] = [
    { key: 'os_number', label: 'OS' },
    { key: 'title', label: 'Título' },
    { key: 'client', label: 'Cliente' },
    { key: 'type', label: 'Tipo' },
    { key: 'status', label: 'Status' },
    { key: 'opened', label: 'Abertura' },
    { key: 'value', label: 'Valor', currency: true },
  ];

  const exportRows = filtered.map((o) => ({
    os_number: o.os_number,
    title: o.title,
    client: o.clients?.razao_social ?? '-',
    type: o.maintenance_type === 'preventiva' ? 'Preventiva' : 'Corretiva',
    status: OS_STATUS_LABELS[o.status] ?? o.status,
    opened: formatDate(o.opened_at),
    value: o.approved_value,
  }));

  const exportSummary: ExportSummaryItem[] = [
    { label: 'Total OS', value: String(exportRows.length) },
    { label: 'Valor Total', value: formatCurrency(filtered.reduce((s, o) => s + o.approved_value, 0)) },
  ];

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Ordens de Serviço</h1>
          <p className="text-gray-500 text-sm mt-0.5">Gestão das ordens de manutenção</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          {isGestor && (
            <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Nova OS</button>
          )}
        </div>
      </div>

      <div className="card p-4 flex gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por OS, título ou cliente..." />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="form-select w-52">
          <option value="">Todos os status</option>
          {Object.entries(OS_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-blue-600" /></div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">OS</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Título</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Cliente</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Tipo</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Abertura</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Valor</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-gray-400">{search || statusFilter ? 'Nenhuma OS encontrada.' : 'Nenhuma ordem de serviço cadastrada.'}</td></tr>
              ) : (
                filtered.map((o) => (
                  <tr key={o.id} className="table-row-hover">
                    <td className="px-5 py-3 font-mono text-xs text-blue-700 font-semibold">{o.os_number}</td>
                    <td className="px-5 py-3 font-medium text-gray-900 max-w-xs truncate">{o.title}</td>
                    <td className="px-5 py-3 text-gray-600">{o.clients?.razao_social ?? '-'}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${o.maintenance_type === 'preventiva' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'}`}>
                        {o.maintenance_type === 'preventiva' ? 'Preventiva' : 'Corretiva'}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span className={`badge ${OS_STATUS_COLORS[o.status] ?? 'bg-gray-100 text-gray-600'}`}>{OS_STATUS_LABELS[o.status]}</span>
                    </td>
                    <td className="px-5 py-3 text-gray-600 text-xs">{formatDate(o.opened_at)}</td>
                    <td className="px-5 py-3 text-right font-medium text-gray-800">
                      {o.approved_value > 0 ? formatCurrency(o.approved_value) : '-'}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openDetail(o)} className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-blue-600 transition-colors text-xs font-medium px-2">Ver</button>
                        {isGestor && (
                          <button onClick={() => openEdit(o)} className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-blue-600 transition-colors"><Edit2 size={15} /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Create/Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Ordem de Serviço' : 'Nova Ordem de Serviço'} size="xl">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Cliente *</label>
              <select value={form.client_id} onChange={(e) => handleClientChange(e.target.value)} className="form-select">
                <option value="">Selecione...</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Contrato *</label>
              <select value={form.contract_id} onChange={f('contract_id')} className="form-select">
                <option value="">Selecione...</option>
                {filteredContracts.map((c) => <option key={c.id} value={c.id}>{c.contract_number}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label className="form-label">Título da OS *</label>
              <input value={form.title} onChange={f('title')} className="form-input" placeholder="Ex: Revisão geral - Toyota Hilux ABC-1234" />
            </div>
            <div>
              <label className="form-label">Tipo de Manutenção</label>
              <select value={form.maintenance_type} onChange={f('maintenance_type')} className="form-select">
                <option value="corretiva">Corretiva</option>
                <option value="preventiva">Preventiva</option>
              </select>
            </div>
            <div>
              <label className="form-label">Prioridade</label>
              <select value={form.priority} onChange={f('priority')} className="form-select">
                <option value="normal">Normal</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </div>
            <div>
              <label className="form-label">Tipo de Ativo</label>
              <select value={form.asset_type} onChange={f('asset_type')} className="form-select">
                <option value="veiculo">Veículo</option>
                <option value="embarcacao">Embarcação</option>
              </select>
            </div>
            <div>
              {form.asset_type === 'veiculo' ? (
                <>
                  <label className="form-label">Veículo</label>
                  <select value={form.vehicle_id} onChange={f('vehicle_id')} className="form-select">
                    <option value="">Nenhum</option>
                    {filteredVehicles.map((v) => <option key={v.id} value={v.id}>{v.plate} - {v.brand} {v.model}</option>)}
                  </select>
                </>
              ) : (
                <>
                  <label className="form-label">Embarcação</label>
                  <select value={form.vessel_id} onChange={f('vessel_id')} className="form-select">
                    <option value="">Nenhuma</option>
                    {filteredVessels.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                  </select>
                </>
              )}
            </div>
            <div className="col-span-2">
              <label className="form-label">Credenciado</label>
              <select value={form.credenciado_id} onChange={f('credenciado_id')} className="form-select">
                <option value="">Selecionar depois</option>
                {credenciados.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Status</label>
              <select value={form.status} onChange={f('status')} className="form-select">
                {Object.entries(OS_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label className="form-label">Descrição da Solicitação</label>
              <textarea value={form.description} onChange={f('description')} className="form-input min-h-[80px] resize-none" placeholder="Descreva o problema ou serviço solicitado..." />
            </div>
            <div className="col-span-2">
              <label className="form-label">Diagnóstico Técnico</label>
              <textarea value={form.diagnosis} onChange={f('diagnosis')} className="form-input min-h-[70px] resize-none" placeholder="Laudo do credenciado..." />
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

      {/* Detail Modal */}
      <Modal open={detailOpen} onClose={() => setDetailOpen(false)} title={`OS ${selectedOS?.os_number}`} size="lg">
        {selectedOS && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`badge ${OS_STATUS_COLORS[selectedOS.status]}`}>{OS_STATUS_LABELS[selectedOS.status]}</span>
              <span className={`badge ${selectedOS.maintenance_type === 'preventiva' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'}`}>{selectedOS.maintenance_type === 'preventiva' ? 'Preventiva' : 'Corretiva'}</span>
              <span className={`badge ${selectedOS.priority === 'urgente' ? 'bg-red-50 text-red-700' : selectedOS.priority === 'alta' ? 'bg-orange-50 text-orange-700' : 'bg-gray-100 text-gray-600'}`}>Prioridade: {selectedOS.priority}</span>
            </div>

            <h3 className="text-lg font-semibold text-gray-900">{selectedOS.title}</h3>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-gray-500 text-xs mb-1">Cliente</p>
                <p className="font-medium text-gray-900">{selectedOS.clients?.razao_social ?? '-'}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-gray-500 text-xs mb-1">Credenciado</p>
                <p className="font-medium text-gray-900">{selectedOS.credenciados?.razao_social ?? 'Não atribuído'}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-gray-500 text-xs mb-1">Ativo</p>
                <p className="font-medium text-gray-900">
                  {selectedOS.asset_type === 'veiculo'
                    ? (selectedOS.vehicles ? `${selectedOS.vehicles.plate} - ${selectedOS.vehicles.brand} ${selectedOS.vehicles.model}` : '-')
                    : (selectedOS.vessels?.name ?? '-')}
                </p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-gray-500 text-xs mb-1">Valor Aprovado</p>
                <p className="font-bold text-emerald-600">{selectedOS.approved_value > 0 ? formatCurrency(selectedOS.approved_value) : '-'}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-gray-500 text-xs mb-1">Abertura</p>
                <p className="font-medium text-gray-900">{formatDate(selectedOS.opened_at)}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-gray-500 text-xs mb-1">Conclusão</p>
                <p className="font-medium text-gray-900">{formatDate(selectedOS.finished_at) ?? '-'}</p>
              </div>
            </div>

            {selectedOS.description && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Descrição</p>
                <p className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3">{selectedOS.description}</p>
              </div>
            )}

            {selectedOS.diagnosis && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Diagnóstico</p>
                <p className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3">{selectedOS.diagnosis}</p>
              </div>
            )}

            {isGestor && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Atualizar Status</p>
                <div className="flex flex-wrap gap-2">
                  {(['em_analise', 'aguardando_diagnostico', 'aguardando_orcamento', 'aguardando_aprovacao', 'aprovada', 'em_execucao', 'finalizada', 'faturada', 'paga', 'cancelada'] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => updateStatus(selectedOS.id, s)}
                      disabled={selectedOS.status === s}
                      className={`text-xs px-3 py-1.5 rounded-lg border font-medium transition-colors ${selectedOS.status === s ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-200 text-gray-600 hover:border-blue-300 hover:text-blue-600'}`}
                    >
                      {OS_STATUS_LABELS[s]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Relatório de Ordens de Serviço"
        subtitle="FleetManager - Gestão de Frotas"
        columns={exportColumns}
        rows={exportRows}
        filters={{ ...(search ? { Busca: search } : {}), ...(statusFilter ? { Status: OS_STATUS_LABELS[statusFilter] ?? statusFilter } : {}) }}
        summary={exportSummary}
        filename="ordens-servico"
      />
    </div>
  );
}
