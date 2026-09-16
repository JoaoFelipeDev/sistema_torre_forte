import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor, Calendar, Car, CheckCircle, Clock, DollarSign, FileText, Plane, Plus, Radio, Truck, TrendingUp, Wrench,
} from 'lucide-react';
import gsap from 'gsap';
import { motion } from 'motion/react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { requestOpenChamado, useNavigation } from '../../contexts/NavigationContext';
import { Aircraft, ClientSummary, Contract, Machine, PreventivePlan, ServiceOrder, Vehicle, Vessel } from '../../types';
import { formatCurrency, formatDate, OS_STATUS_COLORS, getOsStatusLabel } from '../../lib/utils';
import {
  formatDueSummary, getPlanAssetLabel, getPlanCurrentMeter, getPreventiveUrgency, urgencyBadgeClass, urgencyLabel,
  countByUrgency,
} from '../../lib/preventive';
import ClientContractSummary from '../../components/financial/ClientContractSummary';
import ContractOverviewCard from '../../components/contracts/ContractOverviewCard';
import ContractDetailModal from '../../components/contracts/ContractDetailModal';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import KpiCard from '../../components/dashboard/KpiCard';
import DonutChart from '../../components/dashboard/DonutChart';
import OsTrendChart from '../../components/dashboard/OsTrendChart';
import {
  OPEN_STATUSES, INVOICED_STATUSES,
  buildOsTrendData, buildStatusDonut, buildFleetDonut, completionPercent, computeLeadOrCompletion,
} from '../../lib/dashboard-charts';

const RECENT_OS_PAGE_SIZE = 10;

export default function ClienteDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigation();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [aircraft, setAircraft] = useState<Aircraft[]>([]);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [preventivePlans, setPreventivePlans] = useState<PreventivePlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [recentOsPage, setRecentOsPage] = useState(0);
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
    if (reduced || loading || !kpiRef.current) return;
    gsap.fromTo(
      kpiRef.current.children,
      { opacity: 0, y: 24 },
      { opacity: 1, y: 0, duration: 0.6, stagger: 0.08, ease: 'power3.out' },
    );
  }, [loading, reduced]);

  async function loadData() {
    setLoading(true);
    const clientId = profile!.client_id!;
    const [ct, v, ve, mc, ac, os, pp] = await Promise.all([
      supabase.from('contracts').select('*, clients(*)').eq('client_id', clientId).eq('status', 'ativo').order('total_value', { ascending: false }),
      supabase.from('vehicles').select('*').eq('client_id', clientId).order('created_at', { ascending: false }),
      supabase.from('vessels').select('*').eq('client_id', clientId).order('created_at', { ascending: false }),
      supabase.from('machines').select('*').eq('client_id', clientId).order('created_at', { ascending: false }),
      supabase.from('aircraft').select('*').eq('client_id', clientId).order('created_at', { ascending: false }),
      supabase.from('service_orders').select('*, credenciados(razao_social)').eq('client_id', clientId).order('created_at', { ascending: false }),
      supabase.from('preventive_plans').select(`
        id, title, interval_type, interval_value, next_due_value, next_due_date, active, asset_type, client_id,
        vehicles(plate, brand, model, current_km),
        vessels(name, vessel_type, hour_meter),
        machines(name, machine_type, current_hours, current_km),
        aircraft(registration, aircraft_type, flight_hours)
      `).eq('client_id', clientId).eq('active', true),
    ]);
    const loaded = (ct.data ?? []) as Contract[];
    setContracts(loaded);
    setSelectedContractId((prev) => (prev && loaded.some((c) => c.id === prev) ? prev : loaded[0]?.id ?? null));
    setVehicles(v.data ?? []);
    setVessels(ve.data ?? []);
    setMachines(mc.data ?? []);
    setAircraft(ac.data ?? []);
    setOrders((os.data ?? []) as ServiceOrder[]);
    setPreventivePlans((pp.data ?? []) as unknown as PreventivePlan[]);
    setLoading(false);
  }

  const fleet = useMemo(() => ({
    vehicles: vehicles.length,
    vessels: vessels.length,
    machines: machines.length,
    aircraft: aircraft.length,
  }), [vehicles, vessels, machines, aircraft]);

  const frotaTotal = fleet.vehicles + fleet.vessels + fleet.machines + fleet.aircraft;

  const preventiveStats = useMemo(() => {
    const enriched = preventivePlans.map((p) => ({
      urgency: getPreventiveUrgency(p, getPlanCurrentMeter(p)),
    }));
    return countByUrgency(enriched);
  }, [preventivePlans]);

  const preventiveAlerts = useMemo(() => (
    preventivePlans
      .map((plan) => {
        const urgency = getPreventiveUrgency(plan, getPlanCurrentMeter(plan));
        return { ...plan, urgency, assetLabel: getPlanAssetLabel(plan) };
      })
      .filter((p) => p.urgency === 'overdue' || p.urgency === 'due_soon')
      .sort((a, b) => (a.urgency === 'overdue' ? -1 : 0) - (b.urgency === 'overdue' ? -1 : 0))
  ), [preventivePlans]);

  const kpis = useMemo(() => {
    const osAbertas = orders.filter((o) => OPEN_STATUSES.includes(o.status)).length;
    const gastoContrato = orders
      .filter((o) => ['finalizada', 'faturada', 'paga'].includes(o.status))
      .reduce((s, o) => s + (o.approved_value ?? 0), 0);
    const osFaturadas = orders.filter((o) => INVOICED_STATUSES.includes(o.status)).length;
    const lead = computeLeadOrCompletion(orders);
    return { osAbertas, frotaTotal, osFaturadas, gastoContrato, lead };
  }, [orders, frotaTotal]);

  const trendData = useMemo(() => buildOsTrendData(orders), [orders]);
  const osStatusDonut = useMemo(() => buildStatusDonut(orders), [orders]);
  const fleetDonut = useMemo(() => buildFleetDonut(fleet), [fleet]);
  const completionPct = useMemo(() => completionPercent(orders), [orders]);

  const recentOsTotalPages = Math.max(1, Math.ceil(orders.length / RECENT_OS_PAGE_SIZE));
  const recentOsPageSafe = Math.min(recentOsPage, recentOsTotalPages - 1);
  const recentOsPageItems = useMemo(
    () => orders.slice(recentOsPageSafe * RECENT_OS_PAGE_SIZE, (recentOsPageSafe + 1) * RECENT_OS_PAGE_SIZE),
    [orders, recentOsPageSafe],
  );

  const selectedContract = useMemo(
    () => contracts.find((c) => c.id === selectedContractId) ?? contracts[0] ?? null,
    [contracts, selectedContractId],
  );

  const summaryOrders = useMemo(
    () => (selectedContract ? orders.filter((o) => o.contract_id === selectedContract.id) : []),
    [orders, selectedContract],
  );

  const clientSummaries = useMemo<ClientSummary[]>(() => {
    const map = new Map<string, ClientSummary>();
    for (const c of contracts) {
      if (c.clients?.razao_social) {
        map.set(c.client_id, { id: c.client_id, razao_social: c.clients.razao_social });
      }
    }
    return [...map.values()];
  }, [contracts]);

  const panelMotion = reduced
    ? {}
    : { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45 } };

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

  return (
    <div className="p-4 md:p-6 space-y-6 min-h-full bg-navy-950">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Radio size={16} className="text-brass-500 animate-pulse" />
            <span className="text-[11px] uppercase tracking-[0.2em] text-brass-500 font-medium">Painel do Cliente</span>
          </div>
          <h1 className="page-title text-glow-lime">Meu Painel</h1>
          <p className="page-subtitle">
            Visão em tempo real do contrato, frota e ordens de serviço
            {frotaTotal > 0 && (
              <span className="text-steel-500"> · {frotaTotal} ativo{frotaTotal !== 1 ? 's' : ''} na frota</span>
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

      {contracts.length > 0 ? (
        <>
          <div className="space-y-3" data-testid="cliente-dashboard-contracts">
            {contracts.map((c) => (
              <ContractOverviewCard
                key={c.id}
                contract={c}
                selected={selectedContract?.id === c.id && contracts.length > 1}
                onOpen={() => {
                  setSelectedContractId(c.id);
                  setDetailOpen(true);
                }}
              />
            ))}
          </div>
          {selectedContract && (
            <motion.div {...panelMotion} className="dashboard-panel">
              <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-accent-gray/60 pb-4">
                <FileText size={16} className="text-brass-500" />
                <h3 className="text-xs font-display font-semibold uppercase tracking-wider text-fog-100">
                  Resumo do contrato
                </h3>
                <span className="font-mono text-sm font-semibold text-brass-500">{selectedContract.contract_number}</span>
                <span className="badge bg-signal-green-600/10 text-signal-green-600">Ativo</span>
                <span className="ml-auto text-xs text-steel-500">
                  {formatDate(selectedContract.start_date)} — {formatDate(selectedContract.end_date)}
                </span>
              </div>
              <ClientContractSummary contract={selectedContract} orders={summaryOrders} />
            </motion.div>
          )}
        </>
      ) : (
        <div className="dashboard-panel py-10 text-center text-sm text-steel-500">
          Nenhum contrato ativo. Cadastre o primeiro contrato com o gestor.
        </div>
      )}

      <div ref={kpiRef} className="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-4" data-testid="cliente-os-kpis">
        <KpiCard label="OS em Andamento" value={kpis.osAbertas} icon={<Clock size={18} />} accent="lime" />
        <KpiCard label="Frota Total" value={kpis.frotaTotal} icon={<Truck size={18} />} accent="steel" />
        <KpiCard label="OS Faturadas" value={kpis.osFaturadas} icon={<CheckCircle size={18} />} accent="green" />
        <KpiCard label="Gasto no Contrato" value={kpis.gastoContrato} icon={<DollarSign size={18} />} format="currency" accent="purple" />
        <KpiCard
          label={kpis.lead.label}
          value={kpis.lead.value}
          icon={<TrendingUp size={18} />}
          format={kpis.lead.format}
          suffix={kpis.lead.suffix}
          accent="lime"
        />
      </div>

      {(preventiveStats.overdue > 0 || preventiveStats.due_soon > 0) && (
        <div className="grid grid-cols-2 gap-3 md:gap-4">
          <KpiCard label="Preventiva Atrasada" value={preventiveStats.overdue} icon={<Wrench size={18} />} accent="steel" />
          <KpiCard label="Preventiva Vencendo" value={preventiveStats.due_soon} icon={<Calendar size={18} />} accent="lime" />
        </div>
      )}

      {preventiveAlerts.length > 0 && (
        <div className="dashboard-panel overflow-hidden !p-0" data-testid="cliente-preventive-alerts">
          <div className="px-5 py-4 border-b border-steel-600/10 flex items-center gap-2">
            <Wrench size={16} className="text-accent-orange" />
            <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider">Manutenção Preventiva</h3>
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

      <div className="dashboard-panel overflow-hidden !p-0" data-testid="cliente-recent-os">
        <div className="px-5 py-4 border-b border-steel-600/10 flex items-center justify-between">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider">Ordens de Serviço Recentes</h3>
          <span className="text-xs text-steel-600">{orders.length} total</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm table-divider">
            <thead>
              <tr className="bg-navy-800 border-b border-steel-600/10">
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">OS</th>
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">Serviço</th>
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">Status</th>
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">Abertura</th>
                <th className="text-right px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">Valor</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-steel-600">Nenhuma ordem de serviço. Abra a primeira solicitação.</td></tr>
              ) : (
                recentOsPageItems.map((o) => (
                  <tr key={o.id} className="table-row-hover">
                    <td className="px-5 py-3 os-ref text-xs">{o.os_number}</td>
                    <td className="px-5 py-3 font-medium text-fog-100 max-w-xs truncate">{o.title}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${OS_STATUS_COLORS[o.status]}`}>{getOsStatusLabel(o.status, 'cliente')}</span>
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
        {orders.length > RECENT_OS_PAGE_SIZE && (
          <div className="px-5 py-3 border-t border-steel-600/10 flex items-center justify-between gap-3">
            <span className="text-xs text-steel-600">
              Página {recentOsPageSafe + 1} de {recentOsTotalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={recentOsPageSafe === 0}
                onClick={() => setRecentOsPage((p) => Math.max(0, p - 1))}
                className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40"
                data-testid="cliente-recent-os-prev"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={recentOsPageSafe >= recentOsTotalPages - 1}
                onClick={() => setRecentOsPage((p) => Math.min(recentOsTotalPages - 1, p + 1))}
                className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40"
                data-testid="cliente-recent-os-next"
              >
                Próxima
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 min-w-0">
        <motion.div {...panelMotion} className="xl:col-span-7 dashboard-panel min-w-0">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider">Evolução Mensal de OS</h3>
            <div className="flex gap-3 text-[10px] text-steel-400">
              <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-brass-500 inline-block" /> Concluídas</span>
              <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-accent-purple inline-block" /> Total</span>
            </div>
          </div>
          <OsTrendChart data={trendData} />
        </motion.div>

        <motion.div {...panelMotion} className="xl:col-span-5 dashboard-panel">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4">SLA / Conclusão</h3>
          <div className="flex items-center justify-around gap-4">
            <DonutChart data={osStatusDonut} centerValue={`${completionPct}%`} centerLabel="Concluídas" />
          </div>
        </motion.div>

        <motion.div {...panelMotion} className="xl:col-span-4 dashboard-panel">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4">OS por Status</h3>
          <DonutChart data={osStatusDonut} size={120} strokeWidth={18} />
        </motion.div>

        <motion.div {...panelMotion} className="xl:col-span-4 dashboard-panel" data-testid="cliente-frota-kpis">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4">Mix de Frota</h3>
          <DonutChart
            data={fleetDonut}
            size={120}
            strokeWidth={18}
            centerValue={String(frotaTotal)}
            centerLabel="Ativos"
          />
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            {[
              { label: 'Veículos', value: fleet.vehicles, icon: Car },
              { label: 'Embarcações', value: fleet.vessels, icon: Anchor },
              { label: 'Máquinas', value: fleet.machines, icon: Truck },
              { label: 'Aeronaves', value: fleet.aircraft, icon: Plane },
            ]
              .filter(({ value }) => value > 0)
              .map(({ label, value, icon: Icon }) => (
              <div key={label} className="flex items-center gap-2 text-steel-400">
                <Icon size={13} className="text-brass-500" />
                <span>{label}</span>
                <span className="ml-auto font-mono text-fog-100">{value}</span>
              </div>
            ))}
          </div>
        </motion.div>

        <motion.div {...panelMotion} className="xl:col-span-4 dashboard-panel">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4">OS Concluídas</h3>
          <DonutChart
            data={osStatusDonut}
            size={120}
            strokeWidth={18}
            centerValue={`${completionPct}%`}
            centerLabel="Taxa"
          />
          <p className="mt-4 text-center text-xs text-steel-500">
            {orders.filter((o) => ['finalizada', 'faturada', 'paga'].includes(o.status)).length} de {orders.length} ordens
          </p>
        </motion.div>
      </div>

      <ContractDetailModal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        contract={selectedContract}
        clients={clientSummaries}
        canEdit={false}
        onUpdated={loadData}
      />
    </div>
  );
}
