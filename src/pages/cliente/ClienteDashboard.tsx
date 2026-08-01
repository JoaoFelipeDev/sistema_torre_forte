import { useEffect, useState, useRef } from 'react';
import { Anchor, Car, CheckCircle, ClipboardList, Clock, FileText, Plane, Plus, Truck, Wrench } from 'lucide-react';
import gsap from 'gsap';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { requestOpenChamado, useNavigation } from '../../contexts/NavigationContext';
import { Aircraft, Contract, Machine, PreventivePlan, ServiceOrder, Vehicle, Vessel } from '../../types';
import { formatCurrency, formatDate, OS_STATUS_COLORS, OS_STATUS_LABELS } from '../../lib/utils';
import {
  formatDueSummary, getPlanAssetLabel, getPlanCurrentMeter, getPreventiveUrgency, urgencyBadgeClass, urgencyLabel,
} from '../../lib/preventive';
import ContractFinancialPanel from '../../components/financial/ContractFinancialPanel';
import { useReducedMotion } from '../../hooks/useReducedMotion';

export default function ClienteDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigation();
  const [contract, setContract] = useState<Contract | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [aircraft, setAircraft] = useState<Aircraft[]>([]);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [preventiveAlerts, setPreventiveAlerts] = useState<Array<PreventivePlan & { urgency: ReturnType<typeof getPreventiveUrgency>; assetLabel: string }>>([]);
  const [loading, setLoading] = useState(true);
  const kpiRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!profile) return;
    if (!profile.client_id) {
      setLoading(false);
      return;
    }
    loadData();
  }, [profile]);

  useEffect(() => {
    if (reduced || !kpiRef.current) return;
    gsap.fromTo(
      kpiRef.current.children,
      { opacity: 0, y: 16 },
      { opacity: 1, y: 0, duration: 0.5, stagger: 0.08, ease: 'power2.out' }
    );
  }, [loading, reduced]);

  async function loadData() {
    setLoading(true);
    const clientId = profile!.client_id!;
    const [ct, v, ve, mc, ac, os, pp] = await Promise.all([
      supabase.from('contracts').select('*').eq('client_id', clientId).eq('status', 'ativo').order('total_value', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('vehicles').select('*').eq('client_id', clientId).order('created_at', { ascending: false }),
      supabase.from('vessels').select('*').eq('client_id', clientId).order('created_at', { ascending: false }),
      supabase.from('machines').select('*').eq('client_id', clientId).order('created_at', { ascending: false }),
      supabase.from('aircraft').select('*').eq('client_id', clientId).order('created_at', { ascending: false }),
      supabase.from('service_orders').select('*, credenciados(razao_social)').eq('client_id', clientId).order('created_at', { ascending: false }),
      supabase.from('preventive_plans').select(`
        id, title, interval_type, interval_value, next_due_value, next_due_date, active, asset_type,
        vehicles(plate, brand, model, current_km),
        vessels(name, vessel_type, hour_meter),
        machines(name, machine_type, current_hours, current_km),
        aircraft(registration, aircraft_type, flight_hours)
      `).eq('client_id', clientId).eq('active', true),
    ]);
    setContract(ct.data as Contract | null);
    setVehicles(v.data ?? []);
    setVessels(ve.data ?? []);
    setMachines(mc.data ?? []);
    setAircraft(ac.data ?? []);
    setOrders((os.data ?? []) as ServiceOrder[]);
    const alerts = ((pp.data ?? []) as unknown as PreventivePlan[])
      .map((plan) => {
        const currentMeter = getPlanCurrentMeter(plan);
        const urgency = getPreventiveUrgency(plan, currentMeter);
        return { ...plan, urgency, assetLabel: getPlanAssetLabel(plan) };
      })
      .filter((p) => p.urgency === 'overdue' || p.urgency === 'due_soon')
      .sort((a, b) => (a.urgency === 'overdue' ? -1 : 0) - (b.urgency === 'overdue' ? -1 : 0));
    setPreventiveAlerts(alerts);
    setLoading(false);
  }

  if (!profile?.client_id) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <div className="text-center max-w-md space-y-2">
          <p className="text-steel-600 text-sm">Sua conta não está vinculada a um cliente.</p>
          <p className="text-steel-500 text-xs">Peça ao gestor para vincular seu perfil a um cliente no sistema.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <div className="w-8 h-8 border-2 border-brass-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const osAberta = orders.filter((o) => ['aberta', 'em_analise', 'aguardando_diagnostico', 'aguardando_orcamento', 'aguardando_aprovacao'].includes(o.status)).length;
  const osEmExecucao = orders.filter((o) => ['aprovada', 'em_execucao', 'aguardando_liberacao'].includes(o.status)).length;
  const osFinalizada = orders.filter((o) => ['finalizada', 'faturada', 'paga'].includes(o.status)).length;
  const totalAtivos = vehicles.length + vessels.length + machines.length + aircraft.length;

  const fleetKpis = [
    { label: 'Veículos', value: vehicles.length, icon: <Car size={18} />, color: 'text-brass-500 bg-brass-500/10' },
    { label: 'Embarcações', value: vessels.length, icon: <Anchor size={18} />, color: 'text-steel-600 bg-steel-600/10' },
    { label: 'Máquinas', value: machines.length, icon: <Truck size={18} />, color: 'text-orange-400 bg-orange-500/15' },
    { label: 'Aeronaves', value: aircraft.length, icon: <Plane size={18} />, color: 'text-cyan-300 bg-chart-5/10' },
  ];

  const osKpis = [
    { label: 'OS em Aberto', value: osAberta, icon: <Clock size={18} />, color: 'text-brass-500 bg-brass-500/10' },
    { label: 'Em Execução', value: osEmExecucao, icon: <ClipboardList size={18} />, color: 'text-steel-600 bg-steel-600/10' },
    { label: 'Concluídas', value: osFinalizada, icon: <CheckCircle size={18} />, color: 'text-signal-green-600 bg-signal-green-600/10' },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="page-title">Meu Painel</h1>
          <p className="page-subtitle">
            Visão geral do seu contrato e operação
            {totalAtivos > 0 && (
              <span className="text-steel-500"> · {totalAtivos} ativo{totalAtivos !== 1 ? 's' : ''} na frota</span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => { requestOpenChamado(); navigate('service-orders'); }}
          className="btn-primary shrink-0"
        >
          <Plus size={16} /> Abrir Chamado
        </button>
      </div>

      {contract ? (
        <div className="panel p-6">
          <div className="flex items-center gap-2 mb-4">
            <FileText size={16} className="text-brass-500" />
            <span className="font-mono text-sm text-brass-500 font-semibold">{contract.contract_number}</span>
            <span className="badge bg-signal-green-600/10 text-signal-green-600">Ativo</span>
            <span className="text-xs text-steel-600 ml-auto">
              {formatDate(contract.start_date)} — {formatDate(contract.end_date)}
            </span>
          </div>
          <ContractFinancialPanel contract={contract} showLedger />
        </div>
      ) : (
        <div className="panel p-8 text-center">
          <p className="text-steel-600 text-sm">Nenhum contrato ativo. Cadastre o primeiro contrato com o gestor.</p>
        </div>
      )}

      <div>
        <p className="text-xs font-semibold text-steel-500 uppercase tracking-wide mb-3">Frota</p>
        <div ref={kpiRef} className="grid grid-cols-2 lg:grid-cols-4 gap-4" data-testid="cliente-frota-kpis">
          {fleetKpis.map((s) => (
            <div key={s.label} className="panel p-4 flex items-center gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${s.color}`}>{s.icon}</div>
              <div>
                <p className="text-2xl font-mono font-bold text-fog-100">{s.value}</p>
                <p className="text-xs text-steel-600">{s.label}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold text-steel-500 uppercase tracking-wide mb-3">Ordens de Serviço</p>
        <div className="grid grid-cols-3 gap-4" data-testid="cliente-os-kpis">
          {osKpis.map((s) => (
            <div key={s.label} className="panel p-4 flex items-center gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${s.color}`}>{s.icon}</div>
              <div>
                <p className="text-2xl font-mono font-bold text-fog-100">{s.value}</p>
                <p className="text-xs text-steel-600">{s.label}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {preventiveAlerts.length > 0 && (
        <div className="panel overflow-hidden" data-testid="cliente-preventive-alerts">
          <div className="px-5 py-4 border-b border-steel-600/10 flex items-center gap-2">
            <Wrench size={16} className="text-amber-400" />
            <h3 className="text-sm font-display font-semibold text-fog-100">Manutenção Preventiva</h3>
            <button
              type="button"
              onClick={() => navigate('preventive-plans')}
              className="ml-auto text-xs text-brass-500 hover:underline"
            >
              Ver todos
            </button>
          </div>
          <div className="divide-y divide-steel-600/5">
            {preventiveAlerts.slice(0, 5).map((plan) => (
              <div key={plan.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-fog-100 text-sm truncate">{plan.title}</p>
                  <p className="text-xs text-steel-600 truncate">{plan.assetLabel} · venc. {formatDueSummary(plan)}</p>
                </div>
                <span className={`badge shrink-0 ${urgencyBadgeClass(plan.urgency)}`}>
                  {urgencyLabel(plan.urgency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {(vehicles.length > 0 || vessels.length > 0 || machines.length > 0 || aircraft.length > 0) && (
        <div className="grid lg:grid-cols-2 gap-5">
          {vehicles.length > 0 && (
            <div className="panel overflow-hidden">
              <div className="px-5 py-4 border-b border-steel-600/10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Car size={16} className="text-brass-500" />
                  <h3 className="text-sm font-display font-semibold text-fog-100">Frota de Veículos</h3>
                </div>
                <span className="text-xs text-steel-600">{vehicles.length} total</span>
              </div>
              <div className="divide-y divide-steel-600/5">
                {vehicles.slice(0, 6).map((v) => (
                  <div key={v.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <p className="font-mono font-semibold text-fog-100 text-sm">{v.plate}</p>
                      <p className="text-xs text-steel-600">{v.brand} {v.model} · {v.year}</p>
                    </div>
                    <span className={`badge ${v.status === 'ativo' ? 'bg-signal-green-600/10 text-signal-green-600' : 'bg-steel-600/10 text-steel-600'}`}>
                      {v.status === 'ativo' ? 'Ativo' : v.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {vessels.length > 0 && (
            <div className="panel overflow-hidden">
              <div className="px-5 py-4 border-b border-steel-600/10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Anchor size={16} className="text-steel-600" />
                  <h3 className="text-sm font-display font-semibold text-fog-100">Embarcações</h3>
                </div>
                <span className="text-xs text-steel-600">{vessels.length} total</span>
              </div>
              <div className="divide-y divide-steel-600/5">
                {vessels.slice(0, 6).map((v) => (
                  <div key={v.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-fog-100 text-sm">{v.name}</p>
                      <p className="text-xs text-steel-600">{v.vessel_type} · {v.hour_meter}h</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {machines.length > 0 && (
            <div className="panel overflow-hidden">
              <div className="px-5 py-4 border-b border-steel-600/10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Truck size={16} className="text-orange-400" />
                  <h3 className="text-sm font-display font-semibold text-fog-100">Máquinas e Caminhões</h3>
                </div>
                <span className="text-xs text-steel-600">{machines.length} total</span>
              </div>
              <div className="divide-y divide-steel-600/5">
                {machines.slice(0, 6).map((m) => (
                  <div key={m.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-fog-100 text-sm">{m.name}</p>
                      <p className="text-xs text-steel-600">
                        {[m.brand, m.model].filter(Boolean).join(' ')}
                        {m.plate ? ` · ${m.plate}` : ''}
                      </p>
                    </div>
                    <span className={`badge ${m.status === 'ativo' ? 'bg-signal-green-600/10 text-signal-green-600' : 'bg-steel-600/10 text-steel-600'}`}>
                      {m.status === 'ativo' ? 'Ativo' : m.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {aircraft.length > 0 && (
            <div className="panel overflow-hidden">
              <div className="px-5 py-4 border-b border-steel-600/10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Plane size={16} className="text-cyan-300" />
                  <h3 className="text-sm font-display font-semibold text-fog-100">Aeronaves</h3>
                </div>
                <span className="text-xs text-steel-600">{aircraft.length} total</span>
              </div>
              <div className="divide-y divide-steel-600/5">
                {aircraft.slice(0, 6).map((a) => (
                  <div key={a.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <p className="font-mono font-semibold text-fog-100 text-sm">{a.registration}</p>
                      <p className="text-xs text-steel-600">
                        {[a.manufacturer, a.model].filter(Boolean).join(' ')}
                        {a.flight_hours != null ? ` · ${a.flight_hours}h` : ''}
                      </p>
                    </div>
                    <span className={`badge ${a.status === 'ativo' ? 'bg-signal-green-600/10 text-signal-green-600' : 'bg-steel-600/10 text-steel-600'}`}>
                      {a.status === 'ativo' ? 'Ativo' : a.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="panel overflow-hidden">
        <div className="px-5 py-4 border-b border-steel-600/10 flex items-center justify-between">
          <h3 className="text-sm font-display font-semibold text-fog-100">Ordens de Serviço</h3>
          <span className="text-xs text-steel-600">{orders.length} total</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm table-divider">
            <thead>
              <tr className="bg-navy-800 border-b border-steel-600/10">
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-600 uppercase">OS</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-600 uppercase">Serviço</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-600 uppercase">Status</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-600 uppercase">Abertura</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-steel-600 uppercase">Valor</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-steel-600">Nenhuma ordem de serviço. Abra a primeira solicitação.</td></tr>
              ) : (
                orders.slice(0, 10).map((o) => (
                  <tr key={o.id} className="table-row-hover">
                    <td className="px-5 py-3 font-mono text-xs text-brass-500 font-semibold">{o.os_number}</td>
                    <td className="px-5 py-3 font-medium text-fog-100 max-w-xs truncate">{o.title}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${OS_STATUS_COLORS[o.status]}`}>{OS_STATUS_LABELS[o.status]}</span>
                    </td>
                    <td className="px-5 py-3 text-steel-600 text-xs">{formatDate(o.opened_at)}</td>
                    <td className="px-5 py-3 text-right font-mono font-medium text-fog-100">
                      {(o.approved_value ?? 0) > 0 ? formatCurrency(o.approved_value) : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
