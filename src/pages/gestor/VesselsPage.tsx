import { useEffect, useState } from 'react';
import { Anchor, Download, Edit2, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ClientSummary, Contract, Vessel } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import { ASSET_STATUS_COLORS, ASSET_STATUS_LABELS } from '../../lib/utils';

type VesselWithClient = Vessel & { clients?: ClientSummary };

export default function VesselsPage() {
  const [vessels, setVessels] = useState<VesselWithClient[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [filteredContracts, setFilteredContracts] = useState<Contract[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vessel | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [form, setForm] = useState<Partial<Vessel>>({
    name: '', registration_number: '', vessel_type: 'lancha', manufacturer: '', model: '',
    year: new Date().getFullYear(), motorization: '', hour_meter: 0, capacity: '',
    operation_location: '', responsible_person: '', status: 'ativo', notes: '', client_id: '', contract_id: undefined,
  });

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [v, c, ct] = await Promise.all([
      supabase.from('vessels').select('*, clients(razao_social)').order('name'),
      supabase.from('clients').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
      supabase.from('contracts').select('id, contract_number, client_id').eq('status', 'ativo'),
    ]);
    setVessels(v.data as VesselWithClient[] ?? []);
    setClients(c.data as ClientSummary[] ?? []);
    setContracts(ct.data as Contract[] ?? []);
    setLoading(false);
  }

  function openCreate() {
    setEditing(null);
    setForm({ name: '', vessel_type: 'lancha', hour_meter: 0, status: 'ativo', client_id: '' });
    setFilteredContracts([]);
    setError('');
    setModalOpen(true);
  }

  function openEdit(v: Vessel) {
    setEditing(v);
    setForm({ ...v });
    setFilteredContracts(contracts.filter((c) => c.client_id === v.client_id));
    setError('');
    setModalOpen(true);
  }

  function handleClientChange(clientId: string) {
    setForm((prev) => ({ ...prev, client_id: clientId, contract_id: undefined }));
    setFilteredContracts(contracts.filter((c) => c.client_id === clientId));
  }

  async function handleSave() {
    if (!form.name?.trim()) { setError('Nome da embarcação é obrigatório.'); return; }
    if (!form.client_id) { setError('Selecione o cliente.'); return; }
    setSaving(true);
    setError('');

    const payload = {
      name: form.name, registration_number: form.registration_number, vessel_type: form.vessel_type,
      manufacturer: form.manufacturer, model: form.model, year: form.year, motorization: form.motorization,
      hour_meter: form.hour_meter, capacity: form.capacity, operation_location: form.operation_location,
      responsible_person: form.responsible_person, status: form.status, notes: form.notes,
      client_id: form.client_id, contract_id: form.contract_id || null, updated_at: new Date().toISOString(),
    };

    if (editing) {
      const { error: e } = await supabase.from('vessels').update(payload).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar embarcação.'); setSaving(false); return; }
    } else {
      const { error: e } = await supabase.from('vessels').insert(payload);
      if (e) { setError('Erro ao criar embarcação.'); setSaving(false); return; }
    }
    setSaving(false);
    setModalOpen(false);
    loadData();
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir esta embarcação?')) return;
    await supabase.from('vessels').delete().eq('id', id);
    loadData();
  }

  const filtered = vessels.filter(
    (v) =>
      v.name.toLowerCase().includes(search.toLowerCase()) ||
      (v.clients?.razao_social ?? '').toLowerCase().includes(search.toLowerCase()) ||
      (v.vessel_type ?? '').toLowerCase().includes(search.toLowerCase())
  );

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.type === 'number' ? Number(e.target.value) : e.target.value }));

  const exportColumns: ExportColumn[] = [
    { key: 'name', label: 'Embarcação' },
    { key: 'type', label: 'Tipo' },
    { key: 'client', label: 'Cliente' },
    { key: 'year', label: 'Ano' },
    { key: 'hour_meter', label: 'Horímetro', numeric: true },
    { key: 'status', label: 'Status' },
  ];

  const exportRows = filtered.map((v) => ({
    name: v.name,
    type: v.vessel_type,
    client: v.clients?.razao_social ?? '-',
    year: v.year ?? '-',
    hour_meter: v.hour_meter,
    status: ASSET_STATUS_LABELS[v.status] ?? v.status,
  }));

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Embarcações</h1>
          <p className="text-gray-500 text-sm mt-0.5">Frota náutica cadastrada</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Nova Embarcação</button>
        </div>
      </div>

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por nome, tipo ou cliente..." />
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-blue-600" /></div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Embarcação</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Tipo</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Cliente</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Ano</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Horímetro</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-gray-400">{search ? 'Nenhuma embarcação encontrada.' : 'Nenhuma embarcação cadastrada.'}</td></tr>
              ) : (
                filtered.map((v) => (
                  <tr key={v.id} className="table-row-hover">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 bg-cyan-50 rounded-lg flex items-center justify-center flex-shrink-0">
                          <Anchor size={14} className="text-cyan-600" />
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{v.name}</p>
                          {v.registration_number && <p className="text-xs text-gray-500">Insc: {v.registration_number}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-gray-600 capitalize">{v.vessel_type}</td>
                    <td className="px-5 py-3 text-gray-600">{v.clients?.razao_social ?? '-'}</td>
                    <td className="px-5 py-3 text-gray-600">{v.year ?? '-'}</td>
                    <td className="px-5 py-3 text-gray-600">{v.hour_meter?.toLocaleString('pt-BR')} h</td>
                    <td className="px-5 py-3"><span className={`badge ${ASSET_STATUS_COLORS[v.status]}`}>{ASSET_STATUS_LABELS[v.status]}</span></td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEdit(v)} className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-blue-600 transition-colors"><Edit2 size={15} /></button>
                        <button onClick={() => handleDelete(v.id)} className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-red-600 transition-colors"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Embarcação' : 'Nova Embarcação'} size="xl">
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
              <label className="form-label">Contrato</label>
              <select value={form.contract_id ?? ''} onChange={f('contract_id')} className="form-select">
                <option value="">Nenhum</option>
                {filteredContracts.map((c) => <option key={c.id} value={c.id}>{c.contract_number}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Nome da Embarcação *</label>
              <input value={form.name ?? ''} onChange={f('name')} className="form-input" placeholder="Ex: Lancha Águia" />
            </div>
            <div>
              <label className="form-label">Tipo</label>
              <select value={form.vessel_type ?? 'lancha'} onChange={f('vessel_type')} className="form-select">
                <option value="lancha">Lancha</option>
                <option value="barco_apoio">Barco de Apoio</option>
                <option value="rebocador">Rebocador</option>
                <option value="operacional">Embarcação Operacional</option>
                <option value="transporte">Embarcação de Transporte</option>
                <option value="outro">Outro</option>
              </select>
            </div>
            <div>
              <label className="form-label">Fabricante</label>
              <input value={form.manufacturer ?? ''} onChange={f('manufacturer')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Modelo</label>
              <input value={form.model ?? ''} onChange={f('model')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Ano</label>
              <input type="number" value={form.year ?? ''} onChange={f('year')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Horímetro (horas)</label>
              <input type="number" value={form.hour_meter ?? 0} onChange={f('hour_meter')} className="form-input" min="0" />
            </div>
            <div>
              <label className="form-label">Motorização</label>
              <input value={form.motorization ?? ''} onChange={f('motorization')} className="form-input" placeholder="Ex: 2x Yamaha 150 HP" />
            </div>
            <div>
              <label className="form-label">Local de Operação</label>
              <input value={form.operation_location ?? ''} onChange={f('operation_location')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Responsável</label>
              <input value={form.responsible_person ?? ''} onChange={f('responsible_person')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Status</label>
              <select value={form.status ?? 'ativo'} onChange={f('status')} className="form-select">
                <option value="ativo">Ativo</option>
                <option value="inativo">Inativo</option>
                <option value="em_manutencao">Em Manutenção</option>
                <option value="bloqueado">Bloqueado</option>
                <option value="vendido">Vendido</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="form-label">Número de Inscrição / Identificação Náutica</label>
              <input value={form.registration_number ?? ''} onChange={f('registration_number')} className="form-input" />
            </div>
            <div className="col-span-2">
              <label className="form-label">Observações</label>
              <textarea value={form.notes ?? ''} onChange={f('notes')} className="form-input min-h-[70px] resize-none" />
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

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Relatório de Embarcações"
        subtitle="FleetManager - Gestão de Frotas"
        columns={exportColumns}
        rows={exportRows}
        filters={search ? { Busca: search } : {}}
        filename="embarcacoes"
      />
    </div>
  );
}
