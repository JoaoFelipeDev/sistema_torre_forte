import { useEffect, useMemo, useState } from 'react';
import { Download, Edit2, Loader2, Plane, Plus, Search, Trash2 } from 'lucide-react';
import FleetClientScope from '../../components/assets/FleetClientScope';
import FleetMobileCard from '../../components/ui/FleetMobileCard';
import IntegerInput from '../../components/ui/IntegerInput';
import DecimalInput from '../../components/ui/DecimalInput';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import { supabase } from '../../lib/supabase';
import { Aircraft, ClientSummary, Contract } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import { ASSET_STATUS_COLORS, ASSET_STATUS_LABELS } from '../../lib/utils';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';
import { useAuth } from '../../contexts/AuthContext';

type AircraftWithClient = Aircraft & { clients?: ClientSummary };

const EMPTY: Partial<Aircraft> = {
  registration: '', aircraft_type: 'helicoptero', manufacturer: '', model: '',
  year: new Date().getFullYear(), serial_number: '', engine_type: '', flight_hours: 0,
  passenger_capacity: undefined, cargo_capacity_kg: undefined, max_takeoff_weight_kg: undefined,
  cruise_speed_kt: undefined, range_nm: undefined, base_location: '', responsible_person: '',
  status: 'ativo', notes: '', client_id: '', contract_id: undefined,
};

const AIRCRAFT_TYPE_LABELS: Record<string, string> = {
  helicoptero: 'Helicóptero',
  aviao: 'Avião',
  drone: 'Drone',
  outro: 'Outro',
};

export default function AircraftPage() {
  const { profile } = useAuth();
  const { confirm } = useConfirm();
  const canEdit = profile?.role === 'gestor';
  const [aircraft, setAircraft] = useState<AircraftWithClient[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [filteredContracts, setFilteredContracts] = useState<Contract[]>([]);
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Aircraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [form, setForm] = useState<Partial<Aircraft>>({ ...EMPTY });

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [a, c, ct] = await Promise.all([
      supabase.from('aircraft').select('*, clients(razao_social)').order('registration'),
      supabase.from('clients').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
      supabase.from('contracts').select('id, contract_number, client_id').eq('status', 'ativo'),
    ]);
    setAircraft(a.data as AircraftWithClient[] ?? []);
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

  function openEdit(a: Aircraft) {
    setEditing(a);
    setForm({ ...a });
    setFilteredContracts(contracts.filter((c) => c.client_id === a.client_id));
    setError('');
    setModalOpen(true);
  }

  function handleClientChange(clientId: string) {
    setForm((prev) => ({ ...prev, client_id: clientId, contract_id: undefined }));
    setFilteredContracts(contracts.filter((c) => c.client_id === clientId));
  }

  async function handleSave() {
    if (!form.registration?.trim()) { setError('Matrícula/prefixo é obrigatório.'); return; }
    if (!form.client_id) { setError('Selecione o cliente.'); return; }
    setSaving(true);
    setError('');

    const payload = {
      registration: form.registration.trim(),
      aircraft_type: form.aircraft_type ?? 'helicoptero',
      manufacturer: form.manufacturer || null,
      model: form.model || null,
      year: form.year || null,
      serial_number: form.serial_number || null,
      engine_type: form.engine_type || null,
      flight_hours: form.flight_hours ?? 0,
      passenger_capacity: form.passenger_capacity ?? null,
      cargo_capacity_kg: form.cargo_capacity_kg ?? null,
      max_takeoff_weight_kg: form.max_takeoff_weight_kg ?? null,
      cruise_speed_kt: form.cruise_speed_kt ?? null,
      range_nm: form.range_nm ?? null,
      base_location: form.base_location || null,
      responsible_person: form.responsible_person || null,
      status: form.status,
      notes: form.notes || null,
      client_id: form.client_id,
      contract_id: form.contract_id || null,
      updated_at: new Date().toISOString(),
    };

    if (editing) {
      const { error: e } = await supabase.from('aircraft').update(payload).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar.'); setSaving(false); return; }
    } else {
      const { error: e } = await supabase.from('aircraft').insert(payload);
      if (e) { setError('Erro ao criar.'); setSaving(false); return; }
    }
    setSaving(false);
    setModalOpen(false);
    loadData();
  }

  async function handleDelete(id: string) {
    const ok = await confirm({
      title: 'Excluir aeronave',
      description: 'Deseja excluir esta aeronave?',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('aircraft').delete().eq('id', id);
    if (error) {
      toast.error(getDeleteErrorMessage(error, 'aeronave'));
      return;
    }
    toast.success('Aeronave excluída.');
    loadData();
  }

  const countsByClient = useMemo(() => {
    const map: Record<string, number> = {};
    aircraft.forEach((a) => { map[a.client_id] = (map[a.client_id] ?? 0) + 1; });
    return map;
  }, [aircraft]);

  const filtered = aircraft.filter((a) => {
    if (clientFilter && a.client_id !== clientFilter) return false;
    const q = search.toLowerCase();
    if (!q) return true;
    return (
      a.registration.toLowerCase().includes(q) ||
      (a.manufacturer ?? '').toLowerCase().includes(q) ||
      (a.model ?? '').toLowerCase().includes(q) ||
      (a.clients?.razao_social ?? '').toLowerCase().includes(q)
    );
  });

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const val = e.target.type === 'number' ? (e.target.value === '' ? undefined : Number(e.target.value)) : e.target.value;
    setForm((prev) => ({ ...prev, [field]: val }));
  };

  const exportColumns: ExportColumn[] = [
    { key: 'registration', label: 'Matrícula' },
    { key: 'type', label: 'Tipo' },
    { key: 'aircraft', label: 'Aeronave' },
    { key: 'client', label: 'Cliente' },
    { key: 'hours', label: 'Horas voo', numeric: true },
    { key: 'status', label: 'Status' },
  ];

  const exportRows = filtered.map((a) => ({
    registration: a.registration,
    type: AIRCRAFT_TYPE_LABELS[a.aircraft_type] ?? a.aircraft_type,
    aircraft: `${a.manufacturer ?? ''} ${a.model ?? ''}`.trim() || '-',
    client: a.clients?.razao_social ?? '-',
    hours: a.flight_hours ?? 0,
    status: ASSET_STATUS_LABELS[a.status] ?? a.status,
  }));

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Aeronaves</h1>
          <p className="text-steel-400 text-sm mt-0.5">Helicópteros, aviões e drones da frota</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          {canEdit && (
            <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Nova Aeronave</button>
          )}
        </div>
      </div>

      <FleetClientScope
        clients={clients}
        countsByClient={countsByClient}
        value={clientFilter}
        onChange={setClientFilter}
        assetLabelPlural="aeronaves"
      />

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por matrícula, fabricante ou cliente..." />
        </div>
      </div>

      <ResponsiveListTable
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyMessage={search || clientFilter ? 'Nenhuma aeronave encontrada para este filtro.' : 'Nenhuma aeronave cadastrada.'}
        mobile={filtered.map((a) => (
          <FleetMobileCard
            key={a.id}
            icon={(
              <div className="w-8 h-8 bg-indigo-50 rounded-lg flex items-center justify-center">
                <Plane size={15} className="text-indigo-600" />
              </div>
            )}
            title={a.registration}
            subtitle={`${a.manufacturer ?? ''} ${a.model ?? ''}`.trim() || undefined}
            badge={<span className={`badge ${ASSET_STATUS_COLORS[a.status]}`}>{ASSET_STATUS_LABELS[a.status]}</span>}
            fields={[
              { label: 'Tipo', value: AIRCRAFT_TYPE_LABELS[a.aircraft_type] ?? a.aircraft_type },
              { label: 'Cliente', value: a.clients?.razao_social ?? '—' },
              { label: 'Horas', value: `${(a.flight_hours ?? 0).toLocaleString('pt-BR')} h` },
            ]}
            actions={canEdit ? (
              <>
                <button onClick={() => openEdit(a)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors" title="Editar"><Edit2 size={16} /></button>
                <button onClick={() => handleDelete(a.id)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors" title="Excluir"><Trash2 size={16} /></button>
              </>
            ) : undefined}
          />
        ))}
        desktop={(
          <table className="w-full min-w-[640px] text-sm table-divider">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Matrícula</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase hidden md:table-cell">Tipo</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Aeronave</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Cliente</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase hidden xl:table-cell">Horas</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                <th className="table-actions-th px-3 lg:px-4 py-3 w-[88px]" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id} className="table-row-hover">
                  <td className="px-3 lg:px-4 py-3 font-mono font-semibold text-fog-100 whitespace-nowrap">{a.registration}</td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400 whitespace-nowrap hidden md:table-cell">{AIRCRAFT_TYPE_LABELS[a.aircraft_type] ?? a.aircraft_type}</td>
                  <td className="px-3 lg:px-4 py-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 bg-indigo-50 rounded-lg flex items-center justify-center flex-shrink-0">
                        <Plane size={14} className="text-indigo-600" />
                      </div>
                      <span className="text-fog-100 truncate">{a.manufacturer} {a.model}</span>
                    </div>
                  </td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400"><span className="block truncate" title={a.clients?.razao_social ?? '-'}>{a.clients?.razao_social ?? '-'}</span></td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400 whitespace-nowrap hidden xl:table-cell">{(a.flight_hours ?? 0).toLocaleString('pt-BR')} h</td>
                  <td className="px-3 lg:px-4 py-3 whitespace-nowrap"><span className={`badge ${ASSET_STATUS_COLORS[a.status]}`}>{ASSET_STATUS_LABELS[a.status]}</span></td>
                  <td className="table-actions-td px-3 lg:px-4 py-3">
                    {canEdit && (
                      <div className="flex items-center justify-end gap-1 flex-nowrap">
                        <button onClick={() => openEdit(a)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors" title="Editar"><Edit2 size={15} /></button>
                        <button onClick={() => handleDelete(a.id)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors" title="Excluir"><Trash2 size={15} /></button>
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
        <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Aeronave' : 'Nova Aeronave'} size="xl">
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
                <label className="form-label">Matrícula / Prefixo *</label>
                <input value={form.registration ?? ''} onChange={f('registration')} className="form-input uppercase" placeholder="Ex: PR-ABC" />
              </div>
              <div>
                <label className="form-label">Tipo</label>
                <select value={form.aircraft_type ?? 'helicoptero'} onChange={f('aircraft_type')} className="form-select">
                  {Object.entries(AIRCRAFT_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Fabricante</label>
                <input value={form.manufacturer ?? ''} onChange={f('manufacturer')} className="form-input" />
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
                <label className="form-label">Nº Série</label>
                <input value={form.serial_number ?? ''} onChange={f('serial_number')} className="form-input" />
              </div>
              <div>
                <label className="form-label">Tipo de Motor</label>
                <input value={form.engine_type ?? ''} onChange={f('engine_type')} className="form-input" />
              </div>
              <div>
                <label className="form-label">Horas de Voo</label>
                <DecimalInput
                  value={form.flight_hours ?? 0}
                  onChange={(v) => setForm((prev) => ({ ...prev, flight_hours: v }))}
                  fractionDigits={1}
                  min={0}
                />
              </div>
              <div>
                <label className="form-label">Passageiros (capacidade)</label>
                <IntegerInput
                  value={form.passenger_capacity ?? 0}
                  onChange={(v) => setForm((prev) => ({ ...prev, passenger_capacity: v || undefined }))}
                  min={0}
                />
              </div>
              <div>
                <label className="form-label">Carga (kg)</label>
                <IntegerInput
                  value={form.cargo_capacity_kg ?? 0}
                  onChange={(v) => setForm((prev) => ({ ...prev, cargo_capacity_kg: v || undefined }))}
                  min={0}
                />
              </div>
              <div>
                <label className="form-label">Peso Máx. Decolagem (kg)</label>
                <IntegerInput
                  value={form.max_takeoff_weight_kg ?? 0}
                  onChange={(v) => setForm((prev) => ({ ...prev, max_takeoff_weight_kg: v || undefined }))}
                  min={0}
                />
              </div>
              <div>
                <label className="form-label">Vel. Cruzeiro (kt)</label>
                <DecimalInput
                  value={form.cruise_speed_kt ?? 0}
                  onChange={(v) => setForm((prev) => ({ ...prev, cruise_speed_kt: v || undefined }))}
                  fractionDigits={1}
                  min={0}
                />
              </div>
              <div>
                <label className="form-label">Alcance (nm)</label>
                <DecimalInput
                  value={form.range_nm ?? 0}
                  onChange={(v) => setForm((prev) => ({ ...prev, range_nm: v || undefined }))}
                  fractionDigits={1}
                  min={0}
                />
              </div>
              <div>
                <label className="form-label">Base / Local</label>
                <input value={form.base_location ?? ''} onChange={f('base_location')} className="form-input" />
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
        title="Relatório de Aeronaves"
        subtitle="Torre Forte - Frota Aérea"
        columns={exportColumns}
        rows={exportRows}
        filters={search ? { Busca: search } : {}}
        filename="aeronaves"
      />
    </div>
  );
}
