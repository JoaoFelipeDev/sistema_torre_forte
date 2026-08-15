import { useEffect, useMemo, useState } from 'react';
import { Anchor, Download, Edit2, ExternalLink, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import AssetDetailModal from '../../components/assets/AssetDetailModal';
import AssetPhotoField from '../../components/assets/AssetPhotoField';
import FleetClientScope from '../../components/assets/FleetClientScope';
import FleetMobileCard from '../../components/ui/FleetMobileCard';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import { supabase } from '../../lib/supabase';
import { ClientSummary, Contract, Vessel } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import { ASSET_STATUS_COLORS, ASSET_STATUS_LABELS } from '../../lib/utils';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';

type VesselWithClient = Vessel & { clients?: ClientSummary };

const EMPTY: Partial<Vessel> = {
  name: '', registration_number: '', vessel_type: 'lancha', employment_type: '', operation_area: '',
  manufacturer: '', model: '', year: new Date().getFullYear(), motorization: '',
  contract_hour_meter: 0, hour_meter: 0, tank_capacity_liters: undefined,
  capacity: '', operation_location: '', length_total_m: undefined, beam_m: undefined, depth_m: undefined,
  draft_m: undefined, endurance: '', range_text: '', max_speed_knots: undefined, hull_material: '',
  armament: '', engine_count: undefined, engine_power_hp: undefined, propeller_count: undefined,
  cargo_type: '', crew_count: undefined, passenger_capacity: undefined,
  responsible_person: '', status: 'ativo', notes: '', client_id: '', contract_id: undefined,
};

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-sm font-semibold text-fog-100 border-b border-steel-600/20 pb-2 mb-3 col-span-2">{children}</h3>;
}

export default function VesselsPage() {
  const { confirm } = useConfirm();
  const [vessels, setVessels] = useState<VesselWithClient[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [filteredContracts, setFilteredContracts] = useState<Contract[]>([]);
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vessel | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selected, setSelected] = useState<VesselWithClient | null>(null);
  const [form, setForm] = useState<Partial<Vessel>>({ ...EMPTY });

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
    setForm({ ...EMPTY, client_id: '' });
    setFilteredContracts([]);
    setError('');
    setModalOpen(true);
  }

  function openDetail(v: VesselWithClient) {
    setSelected(v);
    setDetailOpen(true);
  }

  function openEdit(v: Vessel) {
    setEditing(v);
    setForm({
      ...v,
      contract_hour_meter: v.contract_hour_meter ?? v.hour_meter ?? 0,
    });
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
    if (!(Number(form.tank_capacity_liters) > 0)) { setError('Capacidade do tanque é obrigatória.'); return; }
    const contractHour = Number(form.contract_hour_meter ?? 0);
    if (contractHour < 0) { setError('Horímetro inicial do contrato inválido.'); return; }
    setSaving(true);
    setError('');

    const payload: Record<string, unknown> = {
      name: form.name,
      registration_number: form.registration_number || null,
      vessel_type: form.vessel_type,
      employment_type: form.employment_type || null,
      operation_area: form.operation_area || null,
      manufacturer: form.manufacturer || null,
      model: form.model || null,
      year: form.year || null,
      motorization: form.motorization || null,
      contract_hour_meter: contractHour,
      tank_capacity_liters: form.tank_capacity_liters,
      capacity: form.capacity || null,
      operation_location: form.operation_location || null,
      length_total_m: form.length_total_m ?? null,
      beam_m: form.beam_m ?? null,
      depth_m: form.depth_m ?? null,
      draft_m: form.draft_m ?? null,
      endurance: form.endurance || null,
      range_text: form.range_text || null,
      max_speed_knots: form.max_speed_knots ?? null,
      hull_material: form.hull_material || null,
      armament: form.armament || null,
      engine_count: form.engine_count ?? null,
      engine_power_hp: form.engine_power_hp ?? null,
      propeller_count: form.propeller_count ?? null,
      cargo_type: form.cargo_type || null,
      crew_count: form.crew_count ?? null,
      passenger_capacity: form.passenger_capacity ?? null,
      responsible_person: form.responsible_person || null,
      status: form.status,
      notes: form.notes || null,
      client_id: form.client_id,
      contract_id: form.contract_id || null,
      updated_at: new Date().toISOString(),
    };

    if (!editing) {
      payload.hour_meter = contractHour;
    }

    if (editing) {
      const { error: e } = await supabase.from('vessels').update(payload).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar embarcação.'); setSaving(false); return; }
      toast.success('Embarcação atualizada.');
    } else {
      const { data, error: e } = await supabase.from('vessels').insert(payload).select('*').single();
      if (e) { setError('Erro ao criar embarcação.'); setSaving(false); return; }
      setEditing(data as Vessel);
      setForm(data as Partial<Vessel>);
      toast.success('Embarcação criada. Adicione a foto abaixo.');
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
      title: 'Excluir embarcação',
      description: 'Deseja excluir esta embarcação?',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('vessels').delete().eq('id', id);
    if (error) {
      toast.error(getDeleteErrorMessage(error, 'embarcação'));
      return;
    }
    toast.success('Embarcação excluída.');
    loadData();
  }

  const countsByClient = useMemo(() => {
    const map: Record<string, number> = {};
    vessels.forEach((v) => { map[v.client_id] = (map[v.client_id] ?? 0) + 1; });
    return map;
  }, [vessels]);

  const filtered = vessels.filter((v) => {
    if (clientFilter && v.client_id !== clientFilter) return false;
    const q = search.toLowerCase();
    if (!q) return true;
    return (
      v.name.toLowerCase().includes(q) ||
      (v.clients?.razao_social ?? '').toLowerCase().includes(q) ||
      (v.vessel_type ?? '').toLowerCase().includes(q) ||
      (v.registration_number ?? '').toLowerCase().includes(q)
    );
  });

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const val = e.target.type === 'number' ? (e.target.value === '' ? undefined : Number(e.target.value)) : e.target.value;
    setForm((prev) => ({ ...prev, [field]: val }));
  };

  const exportColumns: ExportColumn[] = [
    { key: 'name', label: 'Embarcação' },
    { key: 'type', label: 'Tipo' },
    { key: 'client', label: 'Cliente' },
    { key: 'length', label: 'Comprimento (m)' },
    { key: 'max_speed', label: 'Vel. máx (nós)' },
    { key: 'passengers', label: 'Passageiros', numeric: true },
    { key: 'status', label: 'Status' },
  ];

  const exportRows = filtered.map((v) => ({
    name: v.name,
    type: v.vessel_type,
    client: v.clients?.razao_social ?? '-',
    length: v.length_total_m ?? '-',
    max_speed: v.max_speed_knots ?? '-',
    passengers: v.passenger_capacity ?? '-',
    status: ASSET_STATUS_LABELS[v.status] ?? v.status,
  }));

  const exportColumnStyles = {
    name: { wrap: true, width: '28%' },
    type: { width: '8%' },
    client: { wrap: true, width: '22%' },
    length: { width: '10%', align: 'right' as const },
    max_speed: { width: '10%', align: 'right' as const },
    passengers: { width: '10%', align: 'right' as const },
    status: { width: '12%' },
  };

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Embarcações</h1>
          <p className="text-steel-400 text-sm mt-0.5">Frota náutica cadastrada — catálogo técnico ANEXO III</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Nova Embarcação</button>
        </div>
      </div>

      <FleetClientScope
        clients={clients}
        countsByClient={countsByClient}
        value={clientFilter}
        onChange={setClientFilter}
        assetLabelPlural="embarcações"
      />

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por nome, tipo, inscrição ou cliente..." />
        </div>
      </div>

      <ResponsiveListTable
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyMessage={search || clientFilter ? 'Nenhuma embarcação encontrada para este filtro.' : 'Nenhuma embarcação cadastrada.'}
        mobile={filtered.map((v) => (
          <FleetMobileCard
            key={v.id}
            icon={(
              <div className="asset-icon w-8 h-8">
                <Anchor size={14} />
              </div>
            )}
            title={v.name}
            subtitle={v.registration_number ? `Insc: ${v.registration_number}` : undefined}
            badge={<span className={`badge ${ASSET_STATUS_COLORS[v.status]}`}>{ASSET_STATUS_LABELS[v.status]}</span>}
            fields={[
              { label: 'Tipo', value: v.vessel_type?.replace(/_/g, ' ') ?? '—' },
              { label: 'Cliente', value: v.clients?.razao_social ?? '—' },
              { label: 'Comprimento', value: v.length_total_m != null ? `${v.length_total_m} m` : '—' },
              { label: 'Passageiros', value: v.passenger_capacity ?? '—' },
            ]}
            actions={(
              <>
                <button
                  onClick={() => openDetail(v)}
                  data-testid="open-vessel-detail"
                  className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"
                  title="Ver histórico"
                >
                  <ExternalLink size={16} />
                </button>
                <button onClick={() => openEdit(v)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors" title="Editar">
                  <Edit2 size={16} />
                </button>
                <button onClick={() => handleDelete(v.id)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors" title="Excluir">
                  <Trash2 size={16} />
                </button>
              </>
            )}
          />
        ))}
        desktop={(
          <table className="w-full min-w-[640px] text-sm table-divider table-fixed lg:table-auto">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Embarcação</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase hidden sm:table-cell">Tipo</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Cliente</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase whitespace-nowrap hidden xl:table-cell">Comprimento</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase whitespace-nowrap hidden xl:table-cell">Passageiros</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                <th className="table-actions-th px-3 lg:px-4 py-3 w-[108px]" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((v) => (
                <tr key={v.id} className="table-row-hover">
                  <td className="px-3 lg:px-4 py-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="asset-icon w-7 h-7 shrink-0">
                        <Anchor size={13} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-fog-100 truncate" title={v.name}>{v.name}</p>
                        {v.registration_number && <p className="text-xs text-steel-400 truncate">Insc: {v.registration_number}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400 capitalize whitespace-nowrap hidden sm:table-cell">{v.vessel_type?.replace(/_/g, ' ')}</td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400">
                    <span className="block truncate" title={v.clients?.razao_social ?? '-'}>{v.clients?.razao_social ?? '-'}</span>
                  </td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400 whitespace-nowrap hidden xl:table-cell">{v.length_total_m != null ? `${v.length_total_m} m` : '-'}</td>
                  <td className="px-3 lg:px-4 py-3 text-steel-400 whitespace-nowrap hidden xl:table-cell">{v.passenger_capacity ?? '-'}</td>
                  <td className="px-3 lg:px-4 py-3 whitespace-nowrap"><span className={`badge ${ASSET_STATUS_COLORS[v.status]}`}>{ASSET_STATUS_LABELS[v.status]}</span></td>
                  <td className="table-actions-td px-3 lg:px-4 py-3">
                    <div className="flex items-center justify-end gap-1 flex-nowrap">
                      <button
                        onClick={() => openDetail(v)}
                        data-testid="open-vessel-detail"
                        className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"
                        title="Ver histórico"
                      >
                        <ExternalLink size={15} />
                      </button>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Embarcação' : 'Nova Embarcação'} size="2xl">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <SectionTitle>Identificação</SectionTitle>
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
              <input value={form.name ?? ''} onChange={f('name')} className="form-input" placeholder="Ex: SG Borges" />
            </div>
            <div>
              <label className="form-label">Nº Inscrição / Identificação Náutica</label>
              <input value={form.registration_number ?? ''} onChange={f('registration_number')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Tipo de Embarcação</label>
              <select value={form.vessel_type ?? 'lancha'} onChange={f('vessel_type')} className="form-select">
                <option value="etp_g">ETP Grande (Transporte Pessoal)</option>
                <option value="etp_m">ETP Média</option>
                <option value="edvm">EDVM (Desembarque Viatura/Material)</option>
                <option value="lrg">Lancha Representação Grande</option>
                <option value="laep">LAEP (Apoio Ensino/Patrulha)</option>
                <option value="leg">LEG (Emprego Geral)</option>
                <option value="ecsr_p">ECSR Pequena</option>
                <option value="ecsr_m">ECSR Média</option>
                <option value="ambulancha">Ambulancha</option>
                <option value="lancha">Lancha</option>
                <option value="barco_apoio">Barco de Apoio</option>
                <option value="rebocador">Rebocador</option>
                <option value="transporte">Transporte</option>
                <option value="outro">Outro</option>
              </select>
            </div>
            <div>
              <label className="form-label">Tipo de Emprego</label>
              <input value={form.employment_type ?? ''} onChange={f('employment_type')} className="form-input" placeholder="Ex: Transporte de pessoal administrativo" />
            </div>
            <div>
              <label className="form-label">Área de Operação</label>
              <input value={form.operation_area ?? ''} onChange={f('operation_area')} className="form-input" placeholder="Ex: Áreas marítimas abrigadas" />
            </div>
            <div>
              <label className="form-label">Local de Operação</label>
              <input value={form.operation_location ?? ''} onChange={f('operation_location')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Fabricante</label>
              <input value={form.manufacturer ?? ''} onChange={f('manufacturer')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Modelo / Ano</label>
              <div className="flex gap-2">
                <input value={form.model ?? ''} onChange={f('model')} className="form-input flex-1" placeholder="Modelo" />
                <input type="number" value={form.year ?? ''} onChange={f('year')} className="form-input w-24" placeholder="Ano" />
              </div>
            </div>

            <SectionTitle>Dimensões e Navegação</SectionTitle>
            <div>
              <label className="form-label">Comprimento Total (m)</label>
              <input type="number" step="0.01" value={form.length_total_m ?? ''} onChange={f('length_total_m')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Boca (m)</label>
              <input type="number" step="0.01" value={form.beam_m ?? ''} onChange={f('beam_m')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Pontal (m)</label>
              <input type="number" step="0.01" value={form.depth_m ?? ''} onChange={f('depth_m')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Calado Carregado (m)</label>
              <input type="number" step="0.01" value={form.draft_m ?? ''} onChange={f('draft_m')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Autonomia</label>
              <input value={form.endurance ?? ''} onChange={f('endurance')} className="form-input" placeholder="Ex: 6 horas" />
            </div>
            <div>
              <label className="form-label">Raio de Ação</label>
              <input value={form.range_text ?? ''} onChange={f('range_text')} className="form-input" placeholder="Ex: 180 milhas náuticas" />
            </div>
            <div>
              <label className="form-label">Velocidade Máxima (nós)</label>
              <input type="number" step="0.1" value={form.max_speed_knots ?? ''} onChange={f('max_speed_knots')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Material do Casco</label>
              <input value={form.hull_material ?? ''} onChange={f('hull_material')} className="form-input" placeholder="Ex: Aço Naval, Fibra de Vidro" />
            </div>
            <div>
              <label className="form-label">Armamento</label>
              <input value={form.armament ?? ''} onChange={f('armament')} className="form-input" placeholder="Ex: Não aplicável" />
            </div>

            <SectionTitle>Propulsão</SectionTitle>
            <div className="col-span-2">
              <label className="form-label">Propulsão (motores)</label>
              <input value={form.motorization ?? ''} onChange={f('motorization')} className="form-input" placeholder="Ex: Motores Scania e Reversor ZF" />
            </div>
            <div>
              <label className="form-label">Nº de MCP (motores)</label>
              <input type="number" min="0" value={form.engine_count ?? ''} onChange={f('engine_count')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Potência por Motor (HP)</label>
              <input type="number" step="0.01" value={form.engine_power_hp ?? ''} onChange={f('engine_power_hp')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Nº de Hélices</label>
              <input type="number" min="0" value={form.propeller_count ?? ''} onChange={f('propeller_count')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Capacidade do Tanque (L) *</label>
              <input
                type="number"
                step="0.01"
                value={form.tank_capacity_liters ?? ''}
                onChange={f('tank_capacity_liters')}
                className="form-input"
                min="0"
                placeholder="Ex: 1000"
                data-testid="vessel-tank-capacity"
              />
            </div>
            <div>
              <label className="form-label">Horímetro inicial — início do contrato (h) *</label>
              <input
                type="number"
                step="0.1"
                value={form.contract_hour_meter ?? 0}
                onChange={f('contract_hour_meter')}
                className="form-input"
                min="0"
                data-testid="vessel-contract-hour-meter"
              />
              <p className="text-xs text-steel-500 mt-1">
                Leitura quando o contrato começou (ex.: 1.000 h)
              </p>
            </div>
            {editing && (
              <div>
                <label className="form-label">Horímetro atual (h)</label>
                <input
                  type="text"
                  readOnly
                  value={(editing.hour_meter ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                  className="form-input bg-navy-900/50 cursor-not-allowed"
                  data-testid="vessel-hour-meter-readonly"
                />
                <p className="text-xs text-steel-500 mt-1">
                  Atualizado automaticamente por abastecimentos e preventivas
                </p>
              </div>
            )}

            <SectionTitle>Carga e Pessoal</SectionTitle>
            <div>
              <label className="form-label">Tipo e Embalagem (Carga)</label>
              <input value={form.cargo_type ?? ''} onChange={f('cargo_type')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Capacidade de Carga</label>
              <input value={form.capacity ?? ''} onChange={f('capacity')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Tripulantes e Reservas</label>
              <input type="number" min="0" value={form.crew_count ?? ''} onChange={f('crew_count')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Passageiros</label>
              <input type="number" min="0" value={form.passenger_capacity ?? ''} onChange={f('passenger_capacity')} className="form-input" />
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
                assetKind="vessel"
                assetId={editing.id}
                photoPath={form.photo_path}
                onPhotoUpdated={(path) => setForm((prev) => ({ ...prev, photo_path: path }))}
              />
            </div>
          )}
          {!editing && (
            <p className="text-xs text-steel-500 bg-navy-800/40 rounded-lg px-3 py-2">
              Salve a embarcação para enviar a foto do ativo.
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
        kind="vessel"
        vessel={selected}
        clientName={selected?.clients?.razao_social}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Relatório de Embarcações"
        subtitle="Torre Forte - Catálogo Náutico"
        columns={exportColumns}
        rows={exportRows}
        filters={search ? { Busca: search } : {}}
        filename="embarcacoes"
        columnStyles={exportColumnStyles}
      />
    </div>
  );
}
