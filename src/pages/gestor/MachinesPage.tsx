import { useEffect, useMemo, useState } from 'react';
import { Download, Edit2, Loader2, Plus, Search, Trash2, Truck } from 'lucide-react';
import FleetClientScope from '../../components/assets/FleetClientScope';
import FleetMobileCard from '../../components/ui/FleetMobileCard';
import IntegerInput from '../../components/ui/IntegerInput';
import DecimalInput from '../../components/ui/DecimalInput';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import { supabase } from '../../lib/supabase';
import { ClientSummary, Contract, Machine } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import { ASSET_STATUS_COLORS, ASSET_STATUS_LABELS } from '../../lib/utils';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';
import { useAuth } from '../../contexts/AuthContext';

type MachineWithClient = Machine & { clients?: ClientSummary };

const EMPTY: Partial<Machine> = {
  name: '', machine_type: 'caminhao', brand: '', model: '', year: new Date().getFullYear(),
  plate: '', chassis: '', serial_number: '', fuel_type: 'diesel', engine_power_hp: undefined,
  load_capacity_kg: undefined, current_hours: 0, current_km: 0, cost_center: '',
  responsible_unit: '', responsible_person: '', status: 'ativo', notes: '', client_id: '', contract_id: undefined,
};

const MACHINE_TYPE_LABELS: Record<string, string> = {
  caminhao: 'Caminhão',
  escavadeira: 'Escavadeira',
  trator: 'Trator',
  guindaste: 'Guindaste',
  retroescavadeira: 'Retroescavadeira',
  pa_carregadeira: 'Pá Carregadeira',
  motoniveladora: 'Motoniveladora',
  outro: 'Outro',
};

export default function MachinesPage() {
  const { profile } = useAuth();
  const { confirm } = useConfirm();
  const canEdit = profile?.role === 'gestor';
  const [machines, setMachines] = useState<MachineWithClient[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [filteredContracts, setFilteredContracts] = useState<Contract[]>([]);
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Machine | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [form, setForm] = useState<Partial<Machine>>({ ...EMPTY });

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [m, c, ct] = await Promise.all([
      supabase.from('machines').select('*, clients(razao_social)').order('name'),
      supabase.from('clients').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
      supabase.from('contracts').select('id, contract_number, client_id').eq('status', 'ativo'),
    ]);
    setMachines(m.data as MachineWithClient[] ?? []);
    setClients(c.data as ClientSummary[] ?? []);
    setContracts(ct.data as Contract[] ?? []);
    setLoading(false);
  }

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, client_id: '' });
    setFilteredContracts([]);
    setError('');
    setModalOpen(true);
  }

  function openEdit(m: Machine) {
    setEditing(m);
    setForm({ ...m });
    setFilteredContracts(contracts.filter((c) => c.client_id === m.client_id));
    setError('');
    setModalOpen(true);
  }

  function handleClientChange(clientId: string) {
    setForm((prev) => ({ ...prev, client_id: clientId, contract_id: undefined }));
    setFilteredContracts(contracts.filter((c) => c.client_id === clientId));
  }

  async function handleSave() {
    if (!form.name?.trim()) { setError('Nome/identificação é obrigatório.'); return; }
    if (!form.client_id) { setError('Selecione o cliente.'); return; }
    setSaving(true);
    setError('');

    const payload = {
      name: form.name,
      machine_type: form.machine_type ?? 'caminhao',
      brand: form.brand || null,
      model: form.model || null,
      year: form.year || null,
      plate: form.plate || null,
      chassis: form.chassis || null,
      serial_number: form.serial_number || null,
      fuel_type: form.fuel_type || null,
      engine_power_hp: form.engine_power_hp ?? null,
      load_capacity_kg: form.load_capacity_kg ?? null,
      current_hours: form.current_hours ?? 0,
      current_km: form.current_km ?? 0,
      cost_center: form.cost_center || null,
      responsible_unit: form.responsible_unit || null,
      responsible_person: form.responsible_person || null,
      status: form.status,
      notes: form.notes || null,
      client_id: form.client_id,
      contract_id: form.contract_id || null,
      updated_at: new Date().toISOString(),
    };

    if (editing) {
      const { error: e } = await supabase.from('machines').update(payload).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar.'); setSaving(false); return; }
    } else {
      const { error: e } = await supabase.from('machines').insert(payload);
      if (e) { setError('Erro ao criar.'); setSaving(false); return; }
    }
    setSaving(false);
    setModalOpen(false);
    loadData();
  }

  async function handleDelete(id: string) {
    const ok = await confirm({
      title: 'Excluir equipamento',
      description: 'Deseja excluir este equipamento?',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('machines').delete().eq('id', id);
    if (error) {
      toast.error(getDeleteErrorMessage(error, 'equipamento'));
      return;
    }
    toast.success('Equipamento excluído.');
    loadData();
  }

  const countsByClient = useMemo(() => {
    const map: Record<string, number> = {};
    machines.forEach((m) => { map[m.client_id] = (map[m.client_id] ?? 0) + 1; });
    return map;
  }, [machines]);

  const filtered = machines.filter((m) => {
    if (clientFilter && m.client_id !== clientFilter) return false;
    const q = search.toLowerCase();
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      (m.plate ?? '').toLowerCase().includes(q) ||
      (m.clients?.razao_social ?? '').toLowerCase().includes(q)
    );
  });

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const val = e.target.type === 'number' ? (e.target.value === '' ? undefined : Number(e.target.value)) : e.target.value;
    setForm((prev) => ({ ...prev, [field]: val }));
  };

  const exportColumns: ExportColumn[] = [
    { key: 'name', label: 'Identificação' },
    { key: 'type', label: 'Tipo' },
    { key: 'plate', label: 'Placa' },
    { key: 'client', label: 'Cliente' },
    { key: 'hours', label: 'Horas', numeric: true },
    { key: 'status', label: 'Status' },
  ];

  const exportRows = filtered.map((m) => ({
    name: m.name,
    type: MACHINE_TYPE_LABELS[m.machine_type] ?? m.machine_type,
    plate: m.plate ?? '-',
    client: m.clients?.razao_social ?? '-',
    hours: m.current_hours ?? 0,
    status: ASSET_STATUS_LABELS[m.status] ?? m.status,
  }));

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Máquinas e Caminhões</h1>
          <p className="text-steel-400 text-sm mt-0.5">Equipamentos pesados e caminhões da frota</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          {canEdit && (
            <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Novo Equipamento</button>
          )}
        </div>
      </div>

      <FleetClientScope
        clients={clients}
        countsByClient={countsByClient}
        value={clientFilter}
        onChange={setClientFilter}
        assetLabelPlural="equipamentos"
      />

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por nome, placa ou cliente..." />
        </div>
      </div>

      <ResponsiveListTable
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyMessage={search || clientFilter ? 'Nenhum equipamento encontrado para este filtro.' : 'Nenhum equipamento cadastrado.'}
        mobile={filtered.map((m) => (
          <FleetMobileCard
            key={m.id}
            icon={(
              <div className="w-8 h-8 bg-accent-orange/10 rounded-lg flex items-center justify-center">
                <Truck size={15} className="text-accent-orange" />
              </div>
            )}
            title={m.name}
            subtitle={[m.brand, m.model].filter(Boolean).join(' ') || undefined}
            badge={<span className={`badge ${ASSET_STATUS_COLORS[m.status]}`}>{ASSET_STATUS_LABELS[m.status]}</span>}
            fields={[
              { label: 'Tipo', value: MACHINE_TYPE_LABELS[m.machine_type] ?? m.machine_type },
              { label: 'Placa', value: m.plate ?? '—' },
              { label: 'Cliente', value: m.clients?.razao_social ?? '—' },
              {
                label: 'Horas/KM',
                value: `${(m.current_hours ?? 0).toLocaleString('pt-BR')} h${(m.current_km ?? 0) > 0 ? ` · ${m.current_km?.toLocaleString('pt-BR')} km` : ''}`,
              },
            ]}
            actions={canEdit ? (
              <>
                <button onClick={() => openEdit(m)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors" title="Editar"><Edit2 size={16} /></button>
                <button onClick={() => handleDelete(m.id)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors" title="Excluir"><Trash2 size={16} /></button>
              </>
            ) : undefined}
          />
        ))}
        desktop={(
          <table className="w-full min-w-[640px] text-sm table-divider">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Equipamento</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase hidden md:table-cell">Tipo</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase hidden xl:table-cell">Placa</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Cliente</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase whitespace-nowrap hidden xl:table-cell">Horas/KM</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                <th className="table-actions-th px-3 lg:px-4 py-3 w-[88px]" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((m) => (
                <tr key={m.id} className="table-row-hover">
                  <td className="px-3 lg:px-4 py-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 bg-accent-orange/10 rounded-lg flex items-center justify-center flex-shrink-0">
                        <Truck size={14} className="text-accent-orange" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-fog-100 truncate">{m.name}</p>
                        {(m.brand || m.model) && <p className="text-xs text-steel-400 truncate">{m.brand} {m.model}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400 whitespace-nowrap hidden md:table-cell">{MACHINE_TYPE_LABELS[m.machine_type] ?? m.machine_type}</td>
                  <td className="px-3 lg:px-4 py-3 font-mono text-steel-400 whitespace-nowrap hidden xl:table-cell">{m.plate ?? '-'}</td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400"><span className="block truncate" title={m.clients?.razao_social ?? '-'}>{m.clients?.razao_social ?? '-'}</span></td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400 whitespace-nowrap hidden xl:table-cell">
                    {(m.current_hours ?? 0).toLocaleString('pt-BR')} h
                    {(m.current_km ?? 0) > 0 && ` · ${m.current_km?.toLocaleString('pt-BR')} km`}
                  </td>
                  <td className="px-3 lg:px-4 py-3 whitespace-nowrap"><span className={`badge ${ASSET_STATUS_COLORS[m.status]}`}>{ASSET_STATUS_LABELS[m.status]}</span></td>
                  <td className="table-actions-td px-3 lg:px-4 py-3">
                    {canEdit && (
                      <div className="flex items-center justify-end gap-1 flex-nowrap">
                        <button onClick={() => openEdit(m)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors" title="Editar"><Edit2 size={15} /></button>
                        <button onClick={() => handleDelete(m.id)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors" title="Excluir"><Trash2 size={15} /></button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      />

      {canEdit && (
        <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Equipamento' : 'Novo Equipamento'} size="xl">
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
                <label className="form-label">Identificação / Nome *</label>
                <input value={form.name ?? ''} onChange={f('name')} className="form-input" />
              </div>
              <div>
                <label className="form-label">Tipo *</label>
                <select value={form.machine_type ?? 'caminhao'} onChange={f('machine_type')} className="form-select">
                  {Object.entries(MACHINE_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Marca</label>
                <input value={form.brand ?? ''} onChange={f('brand')} className="form-input" />
              </div>
              <div>
                <label className="form-label">Modelo / Ano</label>
                <div className="flex gap-2">
                  <input value={form.model ?? ''} onChange={f('model')} className="form-input flex-1" />
                  <IntegerInput
                    value={form.year ?? 0}
                    onChange={(v) => setForm((prev) => ({ ...prev, year: v }))}
                    className="form-input w-24"
                    min={1900}
                    max={2100}
                    noGrouping
                  />
                </div>
              </div>
              <div>
                <label className="form-label">Placa</label>
                <input value={form.plate ?? ''} onChange={f('plate')} className="form-input uppercase" />
              </div>
              <div>
                <label className="form-label">Chassi / Nº Série</label>
                <input value={form.chassis ?? ''} onChange={f('chassis')} className="form-input" />
              </div>
              <div>
                <label className="form-label">Combustível</label>
                <select value={form.fuel_type ?? 'diesel'} onChange={f('fuel_type')} className="form-select">
                  <option value="diesel">Diesel</option>
                  <option value="gasolina">Gasolina</option>
                  <option value="eletrico">Elétrico</option>
                  <option value="outro">Outro</option>
                </select>
              </div>
              <div>
                <label className="form-label">Potência (HP)</label>
                <IntegerInput
                  value={form.engine_power_hp ?? 0}
                  onChange={(v) => setForm((prev) => ({ ...prev, engine_power_hp: v }))}
                  min={0}
                />
              </div>
              <div>
                <label className="form-label">Capacidade de Carga (kg)</label>
                <IntegerInput
                  value={form.load_capacity_kg ?? 0}
                  onChange={(v) => setForm((prev) => ({ ...prev, load_capacity_kg: v }))}
                  min={0}
                />
              </div>
              <div>
                <label className="form-label">Horímetro (h)</label>
                <DecimalInput
                  value={form.current_hours ?? 0}
                  onChange={(v) => setForm((prev) => ({ ...prev, current_hours: v }))}
                  fractionDigits={1}
                  min={0}
                />
              </div>
              <div>
                <label className="form-label">Quilometragem (km)</label>
                <IntegerInput
                  value={form.current_km ?? 0}
                  onChange={(v) => setForm((prev) => ({ ...prev, current_km: v }))}
                  min={0}
                />
              </div>
              <div>
                <label className="form-label">Centro de Custo</label>
                <input value={form.cost_center ?? ''} onChange={f('cost_center')} className="form-input" />
              </div>
              <div>
                <label className="form-label">Unidade Responsável</label>
                <input value={form.responsible_unit ?? ''} onChange={f('responsible_unit')} className="form-input" />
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
                <label className="form-label">Observações</label>
                <textarea value={form.notes ?? ''} onChange={f('notes')} className="form-input min-h-[70px] resize-none" />
              </div>
            </div>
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
        title="Relatório de Máquinas e Caminhões"
        subtitle="Torre Forte - Frota"
        columns={exportColumns}
        rows={exportRows}
        filters={search ? { Busca: search } : {}}
        filename="maquinas-caminhoes"
      />
    </div>
  );
}
