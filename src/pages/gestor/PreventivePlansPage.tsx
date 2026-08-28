import { useEffect, useMemo, useState } from 'react';
import {
  Calendar, CheckCircle2, ClipboardPlus, Edit2, Loader2, Plus, Search, Trash2, Wrench,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  Aircraft, ClientSummary, Machine, PreventiveAssetType, PreventiveIntervalType, PreventivePlan, Vehicle, Vessel,
} from '../../types';
import Modal from '../../components/Modal';
import FleetMobileCard from '../../components/ui/FleetMobileCard';
import IntegerInput from '../../components/ui/IntegerInput';
import DecimalInput from '../../components/ui/DecimalInput';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import { useAuth } from '../../contexts/AuthContext';
import { consumeOpenPreventivePlanId, OPEN_TARGET_EVENT, requestOpenPreventiveOs, useNavigation } from '../../contexts/NavigationContext';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';
import {
  PREVENTIVE_ASSET_LABELS,
  PREVENTIVE_INTERVAL_LABELS,
  PreventiveUrgency,
  computeNextDueFields,
  formatDueSummary,
  getPlanAssetLabel,
  getPlanContractId,
  getPlanCurrentMeter,
  getPreventiveUrgency,
  urgencyBadgeClass,
  urgencyLabel,
} from '../../lib/preventive';

type PlanRow = PreventivePlan & { urgency: PreventiveUrgency; assetLabel: string; currentMeter?: number };

const PLAN_SELECT = `
  *,
  clients(razao_social),
  vehicles(plate, brand, model, current_km, contract_id),
  vessels(name, vessel_type, hour_meter, contract_id),
  machines(name, machine_type, current_hours, current_km, contract_id),
  aircraft(registration, aircraft_type, flight_hours, contract_id)
`;

const EMPTY_FORM = {
  client_id: '',
  asset_type: 'veiculo' as PreventiveAssetType,
  vehicle_id: '',
  vessel_id: '',
  machine_id: '',
  aircraft_id: '',
  title: '',
  description: '',
  interval_type: 'km' as PreventiveIntervalType,
  interval_value: 5000,
  last_done_value: '' as number | '',
  last_done_date: '',
  active: true,
};

export default function PreventivePlansPage() {
  const { profile } = useAuth();
  const navigate = useNavigation();
  const { confirm } = useConfirm();
  const readOnly = profile?.role === 'cliente';

  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [aircraft, setAircraft] = useState<Aircraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | PreventiveUrgency>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PreventivePlan | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { void loadData(); }, []);

  useEffect(() => {
    if (loading) return;
    const planId = consumeOpenPreventivePlanId();
    if (!planId) return;
    focusPlan(planId);
  }, [loading, plans]);

  useEffect(() => {
    function onOpenTarget(e: Event) {
      const detail = (e as CustomEvent<{ kind?: string; id?: string }>).detail;
      if (detail?.kind !== 'preventive_plan' || !detail.id) return;
      sessionStorage.removeItem('torre_forte_open_preventive_plan');
      focusPlan(detail.id);
    }
    window.addEventListener(OPEN_TARGET_EVENT, onOpenTarget);
    return () => window.removeEventListener(OPEN_TARGET_EVENT, onOpenTarget);
  }, [plans, readOnly]);

  function enrichPlan(raw: PreventivePlan): PlanRow {
    const currentMeter = getPlanCurrentMeter(raw);
    return {
      ...raw,
      currentMeter,
      assetLabel: getPlanAssetLabel(raw),
      urgency: getPreventiveUrgency(raw, currentMeter),
    };
  }

  async function loadData() {
    setLoading(true);
    const queries = [
      supabase.from('preventive_plans').select(PLAN_SELECT).order('updated_at', { ascending: false }),
    ];
    if (!readOnly) {
      queries.push(
        supabase.from('clients').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
        supabase.from('vehicles').select('id, plate, brand, model, client_id, current_km, contract_id').order('plate'),
        supabase.from('vessels').select('id, name, client_id, hour_meter, contract_id').order('name'),
        supabase.from('machines').select('id, name, client_id, current_hours, current_km, contract_id').order('name'),
        supabase.from('aircraft').select('id, registration, client_id, flight_hours, contract_id').order('registration'),
      );
    }
    const results = await Promise.all(queries);
    const plansRes = results[0];
    setPlans(((plansRes.data ?? []) as PreventivePlan[]).map(enrichPlan));
    if (!readOnly && results.length > 1) {
      setClients((results[1].data ?? []) as ClientSummary[]);
      setVehicles((results[2].data ?? []) as Vehicle[]);
      setVessels((results[3].data ?? []) as Vessel[]);
      setMachines((results[4].data ?? []) as Machine[]);
      setAircraft((results[5].data ?? []) as Aircraft[]);
    }
    setLoading(false);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plans.filter((p) => {
      if (urgencyFilter !== 'all' && p.urgency !== urgencyFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q)
        || p.assetLabel.toLowerCase().includes(q)
        || p.clients?.razao_social?.toLowerCase().includes(q)
      );
    });
  }, [plans, search, urgencyFilter]);

  const stats = useMemo(() => ({
    overdue: plans.filter((p) => p.urgency === 'overdue').length,
    due_soon: plans.filter((p) => p.urgency === 'due_soon').length,
    active: plans.filter((p) => p.active).length,
  }), [plans]);

  const clientAssets = useMemo(() => {
    if (!form.client_id) return { vehicles: [], vessels: [], machines: [], aircraft: [] };
    return {
      vehicles: vehicles.filter((v) => v.client_id === form.client_id),
      vessels: vessels.filter((v) => v.client_id === form.client_id),
      machines: machines.filter((m) => m.client_id === form.client_id),
      aircraft: aircraft.filter((a) => a.client_id === form.client_id),
    };
  }, [form.client_id, vehicles, vessels, machines, aircraft]);

  function getSelectedAssetMeter(): number | undefined {
    if (form.asset_type === 'veiculo' && form.vehicle_id) {
      return vehicles.find((v) => v.id === form.vehicle_id)?.current_km;
    }
    if (form.asset_type === 'embarcacao' && form.vessel_id) {
      return vessels.find((v) => v.id === form.vessel_id)?.hour_meter;
    }
    if (form.asset_type === 'maquina' && form.machine_id) {
      const m = machines.find((x) => x.id === form.machine_id);
      if (!m) return undefined;
      return form.interval_type === 'km' ? (m.current_km ?? m.current_hours ?? undefined) : (m.current_hours ?? m.current_km ?? undefined);
    }
    if (form.asset_type === 'aeronave' && form.aircraft_id) {
      return aircraft.find((a) => a.id === form.aircraft_id)?.flight_hours ?? undefined;
    }
    return undefined;
  }

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      client_id: clients[0]?.id ?? profile?.client_id ?? '',
    });
    setError('');
    setModalOpen(true);
  }

  function openEdit(plan: PreventivePlan) {
    setEditing(plan);
    setForm({
      client_id: plan.client_id,
      asset_type: plan.asset_type,
      vehicle_id: plan.vehicle_id ?? '',
      vessel_id: plan.vessel_id ?? '',
      machine_id: plan.machine_id ?? '',
      aircraft_id: plan.aircraft_id ?? '',
      title: plan.title,
      description: plan.description ?? '',
      interval_type: plan.interval_type,
      interval_value: plan.interval_value,
      last_done_value: plan.last_done_value ?? '',
      last_done_date: plan.last_done_date ?? '',
      active: plan.active,
    });
    setError('');
    setModalOpen(true);
  }

  function focusPlan(planId: string) {
    const plan = plans.find((p) => p.id === planId);
    if (!plan) {
      toast.error('Plano preventivo não encontrado.');
      return;
    }
    setUrgencyFilter('all');
    setSearch(plan.title);
    if (!readOnly) openEdit(plan);
  }

  async function handleSave() {
    if (!form.client_id || !form.title.trim()) {
      setError('Cliente e título são obrigatórios.');
      return;
    }
    const assetId =
      form.asset_type === 'veiculo' ? form.vehicle_id
      : form.asset_type === 'embarcacao' ? form.vessel_id
      : form.asset_type === 'maquina' ? form.machine_id
      : form.aircraft_id;
    if (!assetId) {
      setError('Selecione o ativo vinculado ao plano.');
      return;
    }
    if (form.interval_value <= 0) {
      setError('Intervalo deve ser maior que zero.');
      return;
    }

    setSaving(true);
    setError('');
    const currentMeter = getSelectedAssetMeter();
    const lastDoneValue = form.last_done_value === '' ? null : Number(form.last_done_value);
    const lastDoneDate = form.last_done_date || null;
    const nextDue = computeNextDueFields(
      form.interval_type,
      form.interval_value,
      lastDoneValue,
      lastDoneDate,
      currentMeter,
    );

    const payload = {
      client_id: form.client_id,
      asset_type: form.asset_type,
      vehicle_id: form.asset_type === 'veiculo' ? form.vehicle_id : null,
      vessel_id: form.asset_type === 'embarcacao' ? form.vessel_id : null,
      machine_id: form.asset_type === 'maquina' ? form.machine_id : null,
      aircraft_id: form.asset_type === 'aeronave' ? form.aircraft_id : null,
      title: form.title.trim(),
      description: form.description.trim() || null,
      interval_type: form.interval_type,
      interval_value: form.interval_value,
      last_done_value: lastDoneValue,
      last_done_date: lastDoneDate,
      next_due_value: nextDue.next_due_value,
      next_due_date: nextDue.next_due_date,
      active: form.active,
      updated_at: new Date().toISOString(),
    };

    const { error: saveError } = editing
      ? await supabase.from('preventive_plans').update(payload).eq('id', editing.id)
      : await supabase.from('preventive_plans').insert(payload);

    setSaving(false);
    if (saveError) {
      setError(saveError.message);
      return;
    }
    toast.success(editing ? 'Plano atualizado.' : 'Plano preventivo criado.');
    setModalOpen(false);
    void loadData();
  }

  async function handleDelete(plan: PreventivePlan) {
    const ok = await confirm({
      title: 'Excluir plano preventivo',
      description: `Remover "${plan.title}"? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error: delError } = await supabase.from('preventive_plans').delete().eq('id', plan.id);
    if (delError) {
      toast.error(getDeleteErrorMessage(delError));
      return;
    }
    toast.success('Plano excluído.');
    void loadData();
  }

  async function handleMarkDone(plan: PlanRow) {
    const meter = plan.currentMeter;
    const lastDoneValue = plan.interval_type === 'dias' ? plan.last_done_value : (meter ?? plan.last_done_value ?? null);
    const lastDoneDate = plan.interval_type === 'dias' ? new Date().toISOString().slice(0, 10) : (plan.last_done_date ?? null);
    const nextDue = computeNextDueFields(
      plan.interval_type,
      plan.interval_value,
      lastDoneValue,
      lastDoneDate,
      meter,
    );
    const { error: updError } = await supabase.from('preventive_plans').update({
      last_done_value: lastDoneValue,
      last_done_date: lastDoneDate,
      next_due_value: nextDue.next_due_value,
      next_due_date: nextDue.next_due_date,
      updated_at: new Date().toISOString(),
    }).eq('id', plan.id);
    if (updError) {
      toast.error(updError.message);
      return;
    }
    toast.success('Execução registrada — próximo vencimento recalculado.');
    void loadData();
  }

  function handleOpenOs(plan: PlanRow) {
    if (plan.asset_type !== 'veiculo' && plan.asset_type !== 'embarcacao') {
      toast.error('Abertura de OS disponível apenas para veículos e embarcações.');
      return;
    }
    requestOpenPreventiveOs({
      client_id: plan.client_id,
      contract_id: getPlanContractId(plan),
      asset_type: plan.asset_type as 'veiculo' | 'embarcacao',
      vehicle_id: plan.vehicle_id ?? undefined,
      vessel_id: plan.vessel_id ?? undefined,
      title: `Preventiva: ${plan.title}`,
      description: plan.description ?? `Plano preventivo — vencimento ${formatDueSummary(plan)}`,
      maintenance_type: 'preventiva',
      preventive_plan_id: plan.id,
      interval_type: plan.interval_type,
      meter_at_open: plan.interval_type === 'dias' ? null : (plan.next_due_value ?? null),
      planned_due_date: plan.interval_type === 'dias' ? (plan.next_due_date ?? null) : null,
    });
    navigate('service-orders');
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <Loader2 size={28} className="animate-spin text-brass-500" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="page-title">Manutenção Preventiva</h1>
          <p className="page-subtitle">
            Planos por km, horímetro ou calendário
            {readOnly && ' · visualização'}
          </p>
        </div>
        {!readOnly && (
          <button type="button" onClick={openCreate} className="btn-primary shrink-0">
            <Plus size={16} /> Novo Plano
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="panel p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-signal-red-600/10 text-signal-red-600 flex items-center justify-center">
            <Wrench size={18} />
          </div>
          <div>
            <p className="text-2xl font-mono font-bold text-fog-100">{stats.overdue}</p>
            <p className="text-xs text-steel-600">Atrasadas</p>
          </div>
        </div>
        <div className="panel p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-accent-orange/15 text-accent-orange flex items-center justify-center">
            <Calendar size={18} />
          </div>
          <div>
            <p className="text-2xl font-mono font-bold text-fog-100">{stats.due_soon}</p>
            <p className="text-xs text-steel-600">Vencendo</p>
          </div>
        </div>
        <div className="panel p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-signal-green-600/10 text-signal-green-600 flex items-center justify-center">
            <CheckCircle2 size={18} />
          </div>
          <div>
            <p className="text-2xl font-mono font-bold text-fog-100">{stats.active}</p>
            <p className="text-xs text-steel-600">Ativos</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input
            type="search"
            placeholder="Buscar por título, ativo ou cliente..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-input pl-9 w-full"
          />
        </div>
        <select
          value={urgencyFilter}
          onChange={(e) => setUrgencyFilter(e.target.value as typeof urgencyFilter)}
          className="form-select sm:w-44"
        >
          <option value="all">Todos status</option>
          <option value="overdue">Atrasadas</option>
          <option value="due_soon">Vencendo</option>
          <option value="ok">Em dia</option>
        </select>
      </div>

      <ResponsiveListTable
        loading={false}
        isEmpty={filtered.length === 0}
        emptyMessage={plans.length === 0 ? 'Nenhum plano preventivo cadastrado.' : 'Nenhum resultado para os filtros.'}
        mobile={filtered.map((plan) => (
          <FleetMobileCard
            key={plan.id}
            icon={(
              <div className="w-8 h-8 rounded-lg bg-brass-500/10 flex items-center justify-center">
                <Wrench size={14} className="text-brass-500" />
              </div>
            )}
            title={plan.title}
            subtitle={`${PREVENTIVE_ASSET_LABELS[plan.asset_type]} · ${plan.assetLabel}`}
            badge={<span className={`badge ${urgencyBadgeClass(plan.urgency)}`}>{urgencyLabel(plan.urgency)}</span>}
            fields={[
              ...(!readOnly ? [{ label: 'Cliente', value: plan.clients?.razao_social ?? '—' }] : []),
              {
                label: 'Intervalo',
                value: `${plan.interval_value.toLocaleString('pt-BR')} ${plan.interval_type === 'km' ? 'km' : plan.interval_type === 'horas' ? 'h' : 'dias'}`,
              },
              { label: 'Próx. venc.', value: formatDueSummary(plan) },
              ...(!plan.active ? [{ label: 'Situação', value: 'Inativo' }] : []),
            ]}
            actions={(
              <>
                {(plan.asset_type === 'veiculo' || plan.asset_type === 'embarcacao') && plan.active && (
                  <button type="button" title="Abrir OS preventiva" onClick={() => handleOpenOs(plan)} className="p-2 rounded-lg hover:bg-brass-500/10 text-brass-500 transition-colors">
                    <ClipboardPlus size={16} />
                  </button>
                )}
                {!readOnly && plan.active && (
                  <button type="button" title="Registrar execução" onClick={() => void handleMarkDone(plan)} className="p-2 rounded-lg hover:bg-signal-green-600/10 text-signal-green-600 transition-colors">
                    <CheckCircle2 size={16} />
                  </button>
                )}
                {!readOnly && (
                  <>
                    <button type="button" title="Editar" onClick={() => openEdit(plan)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors">
                      <Edit2 size={16} />
                    </button>
                    <button type="button" title="Excluir" onClick={() => void handleDelete(plan)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors">
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              </>
            )}
          />
        ))}
        desktop={(
          <table className="w-full min-w-[640px] text-sm table-divider table-fixed">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Plano</th>
                {!readOnly && (
                  <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Cliente</th>
                )}
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Ativo</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase whitespace-nowrap">Intervalo</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase whitespace-nowrap">Próx. venc.</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                <th className="table-actions-th px-3 lg:px-4 py-3 w-[140px]" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((plan) => (
                <tr key={plan.id} className={`table-row-hover ${!plan.active ? 'opacity-50' : ''}`}>
                  <td className="px-3 lg:px-4 py-3 min-w-0">
                    <p className="font-medium text-fog-100 truncate" title={plan.title}>{plan.title}</p>
                    {!plan.active && <span className="text-[10px] text-steel-500 uppercase">Inativo</span>}
                  </td>
                  {!readOnly && (
                    <td className="px-3 lg:px-4 py-3 min-w-0">
                      <span className="block text-steel-400 text-sm truncate" title={plan.clients?.razao_social ?? undefined}>
                        {plan.clients?.razao_social ?? '—'}
                      </span>
                    </td>
                  )}
                  <td className="px-3 lg:px-4 py-3 min-w-0">
                    <span className="text-[10px] uppercase text-steel-500 block tracking-wide">
                      {PREVENTIVE_ASSET_LABELS[plan.asset_type]}
                    </span>
                    <span className="block text-sm text-fog-200 truncate" title={plan.assetLabel}>
                      {plan.assetLabel}
                    </span>
                  </td>
                  <td className="px-3 lg:px-4 py-3 text-sm text-steel-400 whitespace-nowrap">
                    {plan.interval_value.toLocaleString('pt-BR')}
                    {' '}
                    {plan.interval_type === 'km' ? 'km' : plan.interval_type === 'horas' ? 'h' : 'dias'}
                  </td>
                  <td className="px-3 lg:px-4 py-3 text-sm font-mono text-fog-200 whitespace-nowrap">
                    {formatDueSummary(plan)}
                  </td>
                  <td className="px-3 lg:px-4 py-3 whitespace-nowrap">
                    <span className={`badge ${urgencyBadgeClass(plan.urgency)}`}>
                      {urgencyLabel(plan.urgency)}
                    </span>
                  </td>
                  <td className="table-actions-td px-3 lg:px-4 py-3">
                    <div className="flex items-center justify-end gap-1 flex-nowrap">
                      {(plan.asset_type === 'veiculo' || plan.asset_type === 'embarcacao') && plan.active && (
                        <button
                          type="button"
                          title="Abrir OS preventiva"
                          onClick={() => handleOpenOs(plan)}
                          className="btn-icon text-brass-500 hover:bg-brass-500/10"
                        >
                          <ClipboardPlus size={15} />
                        </button>
                      )}
                      {!readOnly && plan.active && (
                        <button
                          type="button"
                          title="Registrar execução"
                          onClick={() => void handleMarkDone(plan)}
                          className="btn-icon text-signal-green-600 hover:bg-signal-green-600/10"
                        >
                          <CheckCircle2 size={15} />
                        </button>
                      )}
                      {!readOnly && (
                        <>
                          <button type="button" title="Editar" onClick={() => openEdit(plan)} className="btn-icon">
                            <Edit2 size={15} />
                          </button>
                          <button type="button" title="Excluir" onClick={() => void handleDelete(plan)} className="btn-icon text-signal-red-600 hover:bg-signal-red-600/10">
                            <Trash2 size={15} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      />

      {!readOnly && (
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editing ? 'Editar Plano Preventivo' : 'Novo Plano Preventivo'}
        >
          <div className="space-y-4">
            {error && <p className="text-signal-red-600 text-sm">{error}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="form-label">Cliente *</label>
                <select
                  value={form.client_id}
                  onChange={(e) => setForm((f) => ({
                    ...f,
                    client_id: e.target.value,
                    vehicle_id: '',
                    vessel_id: '',
                    machine_id: '',
                    aircraft_id: '',
                  }))}
                  className="form-select w-full"
                >
                  <option value="">Selecione...</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Tipo de ativo *</label>
                <select
                  value={form.asset_type}
                  onChange={(e) => setForm((f) => ({
                    ...f,
                    asset_type: e.target.value as PreventiveAssetType,
                    vehicle_id: '',
                    vessel_id: '',
                    machine_id: '',
                    aircraft_id: '',
                  }))}
                  className="form-select w-full"
                >
                  {Object.entries(PREVENTIVE_ASSET_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="form-label">Ativo *</label>
              {form.asset_type === 'veiculo' && (
                <select value={form.vehicle_id} onChange={(e) => setForm((f) => ({ ...f, vehicle_id: e.target.value }))} className="form-select w-full">
                  <option value="">Selecione o veículo...</option>
                  {clientAssets.vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.plate} — {v.brand} {v.model}</option>
                  ))}
                </select>
              )}
              {form.asset_type === 'embarcacao' && (
                <select value={form.vessel_id} onChange={(e) => setForm((f) => ({ ...f, vessel_id: e.target.value }))} className="form-select w-full">
                  <option value="">Selecione a embarcação...</option>
                  {clientAssets.vessels.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              )}
              {form.asset_type === 'maquina' && (
                <select value={form.machine_id} onChange={(e) => setForm((f) => ({ ...f, machine_id: e.target.value }))} className="form-select w-full">
                  <option value="">Selecione a máquina...</option>
                  {clientAssets.machines.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              )}
              {form.asset_type === 'aeronave' && (
                <select value={form.aircraft_id} onChange={(e) => setForm((f) => ({ ...f, aircraft_id: e.target.value }))} className="form-select w-full">
                  <option value="">Selecione a aeronave...</option>
                  {clientAssets.aircraft.map((a) => (
                    <option key={a.id} value={a.id}>{a.registration}</option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="form-label">Título *</label>
              <input type="text" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} className="form-input w-full" placeholder="Ex.: Troca de óleo e filtros" />
            </div>

            <div>
              <label className="form-label">Descrição</label>
              <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="form-input w-full min-h-[72px]" rows={2} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="form-label">Tipo de intervalo</label>
                <select value={form.interval_type} onChange={(e) => setForm((f) => ({ ...f, interval_type: e.target.value as PreventiveIntervalType }))} className="form-select w-full">
                  {Object.entries(PREVENTIVE_INTERVAL_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Valor do intervalo</label>
                <IntegerInput
                  value={form.interval_value}
                  onChange={(v) => setForm((f) => ({ ...f, interval_value: Math.max(1, v) }))}
                  min={1}
                  className="form-input w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {form.interval_type !== 'dias' && (
                <div>
                  <label className="form-label">Última execução ({form.interval_type === 'km' ? 'km' : 'h'})</label>
                  {form.interval_type === 'km' ? (
                    <IntegerInput
                      value={form.last_done_value === '' ? 0 : Number(form.last_done_value)}
                      onChange={(v) => setForm((f) => ({ ...f, last_done_value: v || '' }))}
                      min={0}
                      className="form-input w-full"
                      placeholder="Opcional — usa hodômetro atual se vazio"
                    />
                  ) : (
                    <DecimalInput
                      value={form.last_done_value === '' ? 0 : Number(form.last_done_value)}
                      onChange={(v) => setForm((f) => ({ ...f, last_done_value: v || '' }))}
                      fractionDigits={1}
                      min={0}
                      className="form-input w-full"
                      placeholder="Opcional — usa hodômetro atual se vazio"
                    />
                  )}
                </div>
              )}
              <div>
                <label className="form-label">Data última execução</label>
                <input type="date" value={form.last_done_date} onChange={(e) => setForm((f) => ({ ...f, last_done_date: e.target.value }))} className="form-input w-full" />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-steel-400 cursor-pointer">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} className="rounded border-steel-600" />
              Plano ativo
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
              <button type="button" onClick={() => void handleSave()} disabled={saving} className="btn-primary">
                {saving ? <Loader2 size={16} className="animate-spin" /> : null}
                {editing ? 'Salvar' : 'Criar plano'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
