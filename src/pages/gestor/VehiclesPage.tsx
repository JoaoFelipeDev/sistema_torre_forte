import { useEffect, useMemo, useState } from 'react';
import { Car, Download, Edit2, ExternalLink, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import AssetDetailModal from '../../components/assets/AssetDetailModal';
import AssetPhotoField from '../../components/assets/AssetPhotoField';
import FleetClientScope from '../../components/assets/FleetClientScope';
import FleetMobileCard from '../../components/ui/FleetMobileCard';
import IntegerInput from '../../components/ui/IntegerInput';
import DecimalInput from '../../components/ui/DecimalInput';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import { supabase } from '../../lib/supabase';
import { ClientSummary, Contract, Vehicle } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import { ASSET_STATUS_COLORS, ASSET_STATUS_LABELS } from '../../lib/utils';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';

type VehicleWithClient = Vehicle & { clients?: ClientSummary };

const EMPTY: Partial<Vehicle> = {
  plate: '', renavam: '', chassis: '', brand: '', model: '', year: new Date().getFullYear(),
  fuel_type: 'flex', current_km: 0, tank_capacity_liters: undefined, vehicle_type: 'automovel', cost_center: '',
  responsible_unit: '', responsible_person: '', status: 'ativo', notes: '', client_id: '', contract_id: undefined,
};

export default function VehiclesPage() {
  const { confirm } = useConfirm();
  const [vehicles, setVehicles] = useState<VehicleWithClient[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [filteredContracts, setFilteredContracts] = useState<Contract[]>([]);
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selected, setSelected] = useState<VehicleWithClient | null>(null);
  const [form, setForm] = useState({ ...EMPTY });

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [v, c, ct] = await Promise.all([
      supabase.from('vehicles').select('*, clients(razao_social)').order('plate'),
      supabase.from('clients').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
      supabase.from('contracts').select('id, contract_number, client_id').eq('status', 'ativo'),
    ]);
    setVehicles(v.data as VehicleWithClient[] ?? []);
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

  function openDetail(v: VehicleWithClient) {
    setSelected(v);
    setDetailOpen(true);
  }

  function openEdit(v: Vehicle) {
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
    if (!form.plate?.trim()) { setError('Placa é obrigatória.'); return; }
    if (!form.brand?.trim() || !form.model?.trim()) { setError('Marca e modelo são obrigatórios.'); return; }
    if (!form.client_id) { setError('Selecione o cliente.'); return; }
    if (!(Number(form.tank_capacity_liters) > 0)) { setError('Capacidade do tanque é obrigatória.'); return; }
    setSaving(true);
    setError('');

    const payload = {
      plate: form.plate, renavam: form.renavam, chassis: form.chassis, brand: form.brand, model: form.model,
      year: form.year, fuel_type: form.fuel_type, current_km: form.current_km,
      tank_capacity_liters: form.tank_capacity_liters,
      vehicle_type: form.vehicle_type,
      cost_center: form.cost_center, responsible_unit: form.responsible_unit, responsible_person: form.responsible_person,
      status: form.status, notes: form.notes, client_id: form.client_id,
      contract_id: form.contract_id || null, updated_at: new Date().toISOString(),
    };

    if (editing) {
      const { error: e } = await supabase.from('vehicles').update(payload).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar veículo.'); setSaving(false); return; }
      toast.success('Veículo atualizado.');
    } else {
      const { data, error: e } = await supabase.from('vehicles').insert(payload).select('*').single();
      if (e) { setError('Erro ao criar veículo.'); setSaving(false); return; }
      setEditing(data as Vehicle);
      setForm(data as Vehicle);
      toast.success('Veículo criado. Adicione a foto abaixo.');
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
      title: 'Excluir veículo',
      description: 'Deseja excluir este veículo?',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('vehicles').delete().eq('id', id);
    if (error) {
      toast.error(getDeleteErrorMessage(error, 'veículo'));
      return;
    }
    toast.success('Veículo excluído.');
    loadData();
  }

  const countsByClient = useMemo(() => {
    const map: Record<string, number> = {};
    vehicles.forEach((v) => { map[v.client_id] = (map[v.client_id] ?? 0) + 1; });
    return map;
  }, [vehicles]);

  const filtered = vehicles.filter((v) => {
    if (clientFilter && v.client_id !== clientFilter) return false;
    const q = search.toLowerCase();
    if (!q) return true;
    return (
      v.plate.toLowerCase().includes(q) ||
      v.brand.toLowerCase().includes(q) ||
      v.model.toLowerCase().includes(q) ||
      (v.clients?.razao_social ?? '').toLowerCase().includes(q)
    );
  });

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.type === 'number' ? Number(e.target.value) : e.target.value }));

  const exportColumns: ExportColumn[] = [
    { key: 'plate', label: 'Placa' },
    { key: 'vehicle', label: 'Veículo' },
    { key: 'client', label: 'Cliente' },
    { key: 'year', label: 'Ano' },
    { key: 'km', label: 'KM', numeric: true },
    { key: 'fuel', label: 'Combustível' },
    { key: 'status', label: 'Status' },
  ];

  const exportRows = filtered.map((v) => ({
    plate: v.plate,
    vehicle: `${v.brand} ${v.model}`,
    client: v.clients?.razao_social ?? '-',
    year: v.year ?? '-',
    km: v.current_km,
    fuel: v.fuel_type ?? '-',
    status: ASSET_STATUS_LABELS[v.status] ?? v.status,
  }));

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Veículos</h1>
          <p className="text-steel-400 text-sm mt-0.5">Frota automotiva cadastrada</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Novo Veículo</button>
        </div>
      </div>

      <FleetClientScope
        clients={clients}
        countsByClient={countsByClient}
        value={clientFilter}
        onChange={setClientFilter}
        assetLabelPlural="veículos"
      />

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por placa, marca, modelo ou cliente..." />
        </div>
      </div>

      <ResponsiveListTable
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyMessage={search || clientFilter ? 'Nenhum veículo encontrado para este filtro.' : 'Nenhum veículo cadastrado.'}
        mobile={filtered.map((v) => (
          <FleetMobileCard
            key={v.id}
            icon={(
              <div className="w-8 h-8 bg-chart-5/10 rounded-lg flex items-center justify-center">
                <Car size={15} className="text-brass-500" />
              </div>
            )}
            title={v.plate}
            subtitle={`${v.brand} ${v.model}`}
            badge={<span className={`badge ${ASSET_STATUS_COLORS[v.status]}`}>{ASSET_STATUS_LABELS[v.status]}</span>}
            fields={[
              { label: 'Cliente', value: v.clients?.razao_social ?? '—' },
              { label: 'Ano', value: v.year ?? '—' },
              { label: 'KM', value: `${v.current_km.toLocaleString('pt-BR')} km` },
              { label: 'Combustível', value: v.fuel_type ?? '—' },
            ]}
            actions={(
              <>
                <button onClick={() => openDetail(v)} data-testid="open-vehicle-detail" className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors" title="Ver histórico">
                  <ExternalLink size={16} />
                </button>
                <button onClick={() => openEdit(v)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors" title="Editar"><Edit2 size={16} /></button>
                <button onClick={() => handleDelete(v.id)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors" title="Excluir"><Trash2 size={16} /></button>
              </>
            )}
          />
        ))}
        desktop={(
          <table className="w-full min-w-[640px] text-sm table-divider">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Placa</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Veículo</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Cliente</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase hidden xl:table-cell">Ano</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase hidden xl:table-cell">KM</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                <th className="table-actions-th px-3 lg:px-4 py-3 w-[108px]" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((v) => (
                <tr key={v.id} className="table-row-hover">
                  <td className="px-3 lg:px-4 py-3 font-mono font-semibold text-fog-100 whitespace-nowrap">{v.plate}</td>
                  <td className="px-3 lg:px-4 py-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 bg-chart-5/10 rounded-lg flex items-center justify-center flex-shrink-0">
                        <Car size={14} className="text-brass-500" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-fog-100 truncate">{v.brand} {v.model}</p>
                        <p className="text-xs text-steel-400">{v.vehicle_type} · {v.fuel_type}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400"><span className="block truncate" title={v.clients?.razao_social ?? '-'}>{v.clients?.razao_social ?? '-'}</span></td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400 whitespace-nowrap hidden xl:table-cell">{v.year ?? '-'}</td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400 whitespace-nowrap hidden xl:table-cell">{v.current_km.toLocaleString('pt-BR')} km</td>
                  <td className="px-3 lg:px-4 py-3 whitespace-nowrap"><span className={`badge ${ASSET_STATUS_COLORS[v.status]}`}>{ASSET_STATUS_LABELS[v.status]}</span></td>
                  <td className="table-actions-td px-3 lg:px-4 py-3">
                    <div className="flex items-center justify-end gap-1 flex-nowrap">
                      <button onClick={() => openDetail(v)} data-testid="open-vehicle-detail" className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors" title="Ver histórico"><ExternalLink size={15} /></button>
                      <button onClick={() => openEdit(v)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors" title="Editar"><Edit2 size={15} /></button>
                      <button onClick={() => handleDelete(v.id)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors" title="Excluir"><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Veículo' : 'Novo Veículo'} size="xl">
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
              <label className="form-label">Placa *</label>
              <input value={form.plate ?? ''} onChange={f('plate')} className="form-input uppercase" placeholder="ABC-1234" />
            </div>
            <div>
              <label className="form-label">Tipo</label>
              <select value={form.vehicle_type ?? ''} onChange={f('vehicle_type')} className="form-select">
                <option value="automovel">Automóvel</option>
                <option value="utilitario">Utilitário</option>
                <option value="caminhonete">Caminhonete</option>
                <option value="caminhao">Caminhão</option>
                <option value="motocicleta">Motocicleta</option>
                <option value="equipamento">Máquina/Equipamento</option>
              </select>
            </div>
            <div>
              <label className="form-label">Marca *</label>
              <input value={form.brand ?? ''} onChange={f('brand')} className="form-input" placeholder="Toyota" />
            </div>
            <div>
              <label className="form-label">Modelo *</label>
              <input value={form.model ?? ''} onChange={f('model')} className="form-input" placeholder="Hilux" />
            </div>
            <div>
              <label className="form-label">Ano</label>
              <IntegerInput
                value={form.year ?? 0}
                onChange={(v) => setForm((prev) => ({ ...prev, year: v }))}
                placeholder="2022"
                min={1900}
                max={2100}
                noGrouping
              />
            </div>
            <div>
              <label className="form-label">Combustível</label>
              <select value={form.fuel_type ?? ''} onChange={f('fuel_type')} className="form-select">
                <option value="flex">Flex</option>
                <option value="gasolina">Gasolina</option>
                <option value="diesel">Diesel</option>
                <option value="etanol">Etanol</option>
                <option value="eletrico">Elétrico</option>
                <option value="hibrido">Híbrido</option>
              </select>
            </div>
            <div>
              <label className="form-label">Capacidade do Tanque (L) *</label>
              <DecimalInput
                value={form.tank_capacity_liters ?? 0}
                onChange={(v) => setForm((prev) => ({ ...prev, tank_capacity_liters: v }))}
                fractionDigits={2}
                min={0}
                placeholder="1.000,00"
                data-testid="vehicle-tank-capacity"
              />
            </div>
            <div>
              <label className="form-label">KM Atual</label>
              <IntegerInput
                value={form.current_km ?? 0}
                onChange={(v) => setForm((prev) => ({ ...prev, current_km: v }))}
                min={0}
              />
            </div>
            <div>
              <label className="form-label">RENAVAM</label>
              <input value={form.renavam ?? ''} onChange={f('renavam')} className="form-input" />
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
          {editing && (
            <div className="border-t border-steel-600/20 pt-4">
              <AssetPhotoField
                assetKind="vehicle"
                assetId={editing.id}
                photoPath={form.photo_path}
                onPhotoUpdated={(path) => setForm((prev) => ({ ...prev, photo_path: path }))}
              />
            </div>
          )}
          {!editing && (
            <p className="text-xs text-steel-500 bg-navy-800/40 rounded-lg px-3 py-2">
              Salve o veículo para enviar a foto do ativo.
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

      <AssetDetailModal
        open={detailOpen}
        onClose={() => { setDetailOpen(false); setSelected(null); }}
        kind="vehicle"
        vehicle={selected}
        clientName={selected?.clients?.razao_social}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Relatório de Veículos"
        subtitle="FleetManager - Gestão de Frotas"
        columns={exportColumns}
        rows={exportRows}
        filters={search ? { Busca: search } : {}}
        filename="veiculos"
      />
    </div>
  );
}
