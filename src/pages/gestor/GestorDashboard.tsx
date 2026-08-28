import { useEffect, useState, useMemo, useRef } from 'react';
import {
  Calendar, CheckCircle, ClipboardList, Clock, DollarSign, Radio, TrendingUp, Truck, Wrench, X,
} from 'lucide-react';
import gsap from 'gsap';
import { motion } from 'motion/react';
import { supabase } from '../../lib/supabase';
import {
  formatCurrency, OS_STATUS_COLORS, OS_STATUS_LABELS, CONTRACT_STATUS_LABELS,
} from '../../lib/utils';
import { Client, Contract } from '../../types';
import ContractFinancialPanel from '../../components/financial/ContractFinancialPanel';
import FinancialFunnelKpis from '../../components/financial/FinancialFunnelKpis';
import { aggregateContractFinancials } from '../../lib/finance';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import KpiCard from '../../components/dashboard/KpiCard';
import DonutChart from '../../components/dashboard/DonutChart';
import OsTrendChart, { TrendPoint } from '../../components/dashboard/OsTrendChart';
import CredenciadoBarChart, { CredenciadoBar } from '../../components/dashboard/CredenciadoBarChart';
import { PreventivePlan } from '../../types';
import { countByUrgency, getPlanCurrentMeter, getPreventiveUrgency } from '../../lib/preventive';

interface ContractWithClient extends Contract {
  clients: Client;
}

interface OsRow {
  status: string;
  approved_value: number;
  os_number: string;
  title: string;
  created_at: string;
  opened_at?: string;
  finished_at?: string;
  credenciado_id?: string;
  client_id: string;
  contract_id: string;
  clients?: { razao_social: string };
  credenciados?: { razao_social: string };
}

const OPEN_STATUSES = ['aberta', 'em_analise', 'aguardando_diagnostico', 'aguardando_orcamento', 'aguardando_aprovacao', 'aguardando_liberacao', 'aprovada', 'em_execucao'];
const DONE_STATUSES = ['finalizada', 'faturada', 'paga'];
const INVOICED_STATUSES = ['faturada', 'paga'];

const STATUS_CHART_COLORS: Record<string, string> = {
  aberta: '#91AF00',
  em_analise: '#D4D4D4',
  aguardando_diagnostico: '#9CA3AF',
  aguardando_orcamento: '#6B7280',
  aguardando_aprovacao: '#A3C218',
  aguardando_liberacao: '#F07122',
  aprovada: '#91AF00',
  em_execucao: '#A262F1',
  finalizada: '#91AF00',
  faturada: '#A262F1',
  paga: '#6B7280',
  cancelada: '#e64343',
  reprovada: '#c23b3b',
};

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

type ViewMode = 'global' | 'individual';

const RECENT_OS_PAGE_SIZE = 10;

export default function GestorDashboard() {
  const [allOrders, setAllOrders] = useState<OsRow[]>([]);
  const [contracts, setContracts] = useState<ContractWithClient[]>([]);
  const [fleetCounts, setFleetCounts] = useState({ vehicles: 0, vessels: 0, machines: 0, aircraft: 0 });
  const [fleetByClient, setFleetByClient] = useState<Record<string, { vehicles: number; vessels: number; machines: number; aircraft: number }>>({});
  const [clientNames, setClientNames] = useState<Record<string, string>>({});
  const [approvedBudgets, setApprovedBudgets] = useState(0);
  const [preventivePlansRaw, setPreventivePlansRaw] = useState<PreventivePlan[]>([]);
  const [todayAppointments, setTodayAppointments] = useState<{ id: string; title: string; starts_at: string }[]>([]);
  const [directOrdersSummary, setDirectOrdersSummary] = useState({ awaiting: 0, toReceive: 0 });
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('global');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterClient, setFilterClient] = useState('all');
  const [selectedContract, setSelectedContract] = useState<ContractWithClient | null>(null);
  const [recentOsPage, setRecentOsPage] = useState(0);
  const kpiRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => { loadDashboard(); }, []);

  useEffect(() => {
    setSelectedContract(null);
    setRecentOsPage(0);
  }, [filterStatus, filterClient]);

  useEffect(() => {
    if (reduced || loading || !kpiRef.current) return;
    gsap.fromTo(
      kpiRef.current.children,
      { opacity: 0, y: 24 },
      { opacity: 1, y: 0, duration: 0.6, stagger: 0.08, ease: 'power3.out' },
    );
  }, [loading, reduced]);

  async function loadDashboard() {
    setLoading(true);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const [contractsRes, clientsRes, vehicles, vessels, machines, aircraft, orders, budgets, preventiveRes, apptsRes, directOrdersRes] = await Promise.all([
      supabase.from('contracts').select('*, clients(*)').order('created_at', { ascending: false }),
      supabase.from('clients').select('id, razao_social').eq('status', 'ativo'),
      supabase.from('vehicles').select('id, client_id'),
      supabase.from('vessels').select('id, client_id'),
      supabase.from('machines').select('id, client_id'),
      supabase.from('aircraft').select('id, client_id'),
      supabase.from('service_orders').select(
        'status, approved_value, os_number, title, created_at, opened_at, finished_at, credenciado_id, client_id, contract_id, clients(razao_social), credenciados(razao_social)',
      ).order('created_at', { ascending: false }),
      supabase.from('budgets').select('id').eq('status', 'aprovado'),
      supabase.from('preventive_plans').select(`
        id, client_id, interval_type, interval_value, next_due_value, next_due_date, active,
        vehicles(current_km), vessels(hour_meter), machines(current_hours, current_km), aircraft(flight_hours)
      `).eq('active', true),
      supabase.from('appointments').select('id, title, starts_at')
        .gte('starts_at', todayStart.toISOString())
        .lte('starts_at', todayEnd.toISOString())
        .order('starts_at'),
      supabase.from('direct_orders').select('status, total'),
    ]);

    const os = (orders.data ?? []) as unknown as OsRow[];
    setAllOrders(os);
    setContracts((contractsRes.data ?? []) as ContractWithClient[]);
    const names: Record<string, string> = {};
    (clientsRes.data ?? []).forEach((c: { id: string; razao_social: string }) => {
      names[c.id] = c.razao_social;
    });
    setClientNames(names);

    type FleetAsset = { id: string; client_id: string };
    const tally = (items: FleetAsset[] | null) => {
      const total = items?.length ?? 0;
      const byClient: Record<string, number> = {};
      items?.forEach((item) => {
        if (item.client_id) byClient[item.client_id] = (byClient[item.client_id] ?? 0) + 1;
      });
      return { total, byClient };
    };

    const v = tally(vehicles.data as FleetAsset[] | null);
    const vs = tally(vessels.data as FleetAsset[] | null);
    const m = tally(machines.data as FleetAsset[] | null);
    const a = tally(aircraft.data as FleetAsset[] | null);

    const clientIds = new Set([
      ...Object.keys(v.byClient),
      ...Object.keys(vs.byClient),
      ...Object.keys(m.byClient),
      ...Object.keys(a.byClient),
    ]);
    const byClient: Record<string, { vehicles: number; vessels: number; machines: number; aircraft: number }> = {};
    clientIds.forEach((cid) => {
      byClient[cid] = {
        vehicles: v.byClient[cid] ?? 0,
        vessels: vs.byClient[cid] ?? 0,
        machines: m.byClient[cid] ?? 0,
        aircraft: a.byClient[cid] ?? 0,
      };
    });

    setFleetByClient(byClient);
    setFleetCounts({
      vehicles: v.total,
      vessels: vs.total,
      machines: m.total,
      aircraft: a.total,
    });
    setApprovedBudgets(budgets.data?.length ?? 0);
    setPreventivePlansRaw((preventiveRes.data ?? []) as unknown as PreventivePlan[]);
    setTodayAppointments((apptsRes.data ?? []) as { id: string; title: string; starts_at: string }[]);
    const directRows = (directOrdersRes.data ?? []) as { status: string; total: number }[];
    setDirectOrdersSummary({
      awaiting: directRows.filter((o) => o.status === 'orcamento_enviado').length,
      toReceive: directRows
        .filter((o) => ['aprovado', 'em_execucao', 'concluido'].includes(o.status))
        .reduce((s, o) => s + (Number(o.total) || 0), 0),
    });
    setLoading(false);
  }

  const preventiveStats = useMemo(() => {
    const enriched = preventivePlansRaw
      .filter((p) => filterClient === 'all' || p.client_id === filterClient)
      .map((p) => ({ urgency: getPreventiveUrgency(p, getPlanCurrentMeter(p)) }));
    return countByUrgency(enriched);
  }, [preventivePlansRaw, filterClient]);

  const hasFilters = filterStatus !== 'all' || filterClient !== 'all';

  const filteredContracts = useMemo(() => contracts.filter((c) => {
    if (filterStatus !== 'all' && c.status !== filterStatus) return false;
    if (filterClient !== 'all' && c.client_id !== filterClient) return false;
    return true;
  }), [contracts, filterStatus, filterClient]);

  const filteredContractIds = useMemo(
    () => new Set(filteredContracts.map((c) => c.id)),
    [filteredContracts],
  );

  const filteredOrders = useMemo(() => {
    if (!hasFilters) return allOrders;
    return allOrders.filter((o) => {
      if (filterClient !== 'all' && o.client_id !== filterClient) return false;
      if (filterStatus !== 'all' && !filteredContractIds.has(o.contract_id)) return false;
      return true;
    });
  }, [allOrders, hasFilters, filterClient, filterStatus, filteredContractIds]);

  const scopedFleet = useMemo(() => {
    if (filterClient === 'all') return fleetCounts;
    const c = fleetByClient[filterClient];
    return c ?? { vehicles: 0, vessels: 0, machines: 0, aircraft: 0 };
  }, [filterClient, fleetCounts, fleetByClient]);

  const scopedFinancial = useMemo(() => {
    if (!hasFilters) return aggregateContractFinancials(contracts.filter((c) => c.status === 'ativo'));
    return aggregateContractFinancials(filteredContracts);
  }, [contracts, filteredContracts, hasFilters]);

  const clientOptions = useMemo(() => {
    const seen = new Map<string, string>(Object.entries(clientNames));
    contracts.forEach((c) => { if (c.clients?.razao_social) seen.set(c.client_id, c.clients.razao_social); });
    Object.keys(fleetByClient).forEach((id) => {
      if (!seen.has(id)) seen.set(id, clientNames[id] ?? 'Cliente');
    });
    return Array.from(seen.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [contracts, clientNames, fleetByClient]);

  const fleetByClientRows = useMemo(() => (
    Object.entries(fleetByClient)
      .map(([id, counts]) => ({
        id,
        name: clientNames[id] ?? clientOptions.find(([cid]) => cid === id)?.[1] ?? 'Cliente',
        ...counts,
        total: counts.vehicles + counts.vessels + counts.machines + counts.aircraft,
      }))
      .filter((r) => filterClient === 'all' || r.id === filterClient)
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
  ), [fleetByClient, clientNames, clientOptions, filterClient]);

  const recentOsTotalPages = Math.max(1, Math.ceil(filteredOrders.length / RECENT_OS_PAGE_SIZE));
  const recentOsPageSafe = Math.min(recentOsPage, recentOsTotalPages - 1);
  const recentOS = useMemo(
    () => filteredOrders.slice(recentOsPageSafe * RECENT_OS_PAGE_SIZE, (recentOsPageSafe + 1) * RECENT_OS_PAGE_SIZE),
    [filteredOrders, recentOsPageSafe],
  );

  const completionPct = useMemo(() => (
    filteredOrders.length > 0
      ? Math.round((filteredOrders.filter((o) => DONE_STATUSES.includes(o.status)).length / filteredOrders.length) * 100)
      : 0
  ), [filteredOrders]);

  const kpis = useMemo(() => {
    const osAbertas = filteredOrders.filter((o) => OPEN_STATUSES.includes(o.status)).length;
    const frotaTotal = scopedFleet.vehicles + scopedFleet.vessels + scopedFleet.machines + scopedFleet.aircraft;
    const osFaturadas = filteredOrders.filter((o) => INVOICED_STATUSES.includes(o.status)).length;
    const valorFaturado = filteredOrders
      .filter((o) => INVOICED_STATUSES.includes(o.status))
      .reduce((s, o) => s + (o.approved_value ?? 0), 0);

    const finishedWithDates = filteredOrders.filter((o) => o.finished_at && (o.opened_at || o.created_at));
    let kpi5Value = 0;
    let kpi5Format: 'number' | 'percent' = 'percent';
    let kpi5Label = 'Taxa de Conclusão';

    if (finishedWithDates.length >= 3) {
      const totalDays = finishedWithDates.reduce((s, o) => {
        const start = new Date(o.opened_at ?? o.created_at).getTime();
        const end = new Date(o.finished_at!).getTime();
        return s + (end - start) / (1000 * 60 * 60 * 24);
      }, 0);
      kpi5Value = totalDays / finishedWithDates.length;
      kpi5Format = 'number';
      kpi5Label = 'Lead Time Médio (dias)';
    } else {
      kpi5Value = filteredOrders.length > 0
        ? (filteredOrders.filter((o) => DONE_STATUSES.includes(o.status)).length / filteredOrders.length) * 100
        : 0;
    }

    return {
      osAbertas,
      frotaTotal,
      osFaturadas: hasFilters ? osFaturadas : (osFaturadas || approvedBudgets),
      valorFaturado: valorFaturado > 0 ? valorFaturado : scopedFinancial.invoiced,
      kpi5Value,
      kpi5Format,
      kpi5Label,
    };
  }, [filteredOrders, scopedFleet, scopedFinancial, hasFilters, approvedBudgets]);

  const trendData = useMemo((): TrendPoint[] => {
    const now = new Date();
    const months: TrendPoint[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = `${MONTH_LABELS[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`;
      const inMonth = filteredOrders.filter((o) => {
        const cd = new Date(o.created_at);
        return cd.getFullYear() === d.getFullYear() && cd.getMonth() === d.getMonth();
      });
      const concluidas = inMonth.filter((o) => DONE_STATUSES.includes(o.status)).length;
      months.push({
        month: label,
        total: inMonth.length,
        concluidas,
        taxa: inMonth.length > 0 ? Math.round((concluidas / inMonth.length) * 100) : 0,
      });
    }
    return months;
  }, [filteredOrders]);

  const osStatusDonut = useMemo(() => {
    const groups: Record<string, number> = {};
    filteredOrders.forEach((o) => { groups[o.status] = (groups[o.status] ?? 0) + 1; });
    return Object.entries(groups)
      .map(([status, value]) => ({
        label: OS_STATUS_LABELS[status] ?? status,
        value,
        color: STATUS_CHART_COLORS[status] ?? '#727880',
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [filteredOrders]);

  const fleetDonut = useMemo(() => [
    { label: 'Veículos', value: scopedFleet.vehicles, color: '#91AF00' },
    { label: 'Embarcações', value: scopedFleet.vessels, color: '#F07122' },
    { label: 'Máquinas', value: scopedFleet.machines, color: '#A262F1' },
    { label: 'Aeronaves', value: scopedFleet.aircraft, color: '#D4D4D4' },
  ], [scopedFleet]);

  const credenciadoBars = useMemo((): CredenciadoBar[] => {
    const map = new Map<string, CredenciadoBar>();
    filteredOrders.forEach((o) => {
      const name = o.credenciados?.razao_social ?? 'Sem credenciado';
      const cur = map.get(name) ?? { name, count: 0, value: 0 };
      cur.count += 1;
      cur.value += o.approved_value ?? 0;
      map.set(name, cur);
    });
    return Array.from(map.values());
  }, [filteredOrders]);

  const topClients = useMemo(() => {
    const map = new Map<string, { name: string; count: number; value: number }>();
    filteredOrders.forEach((o) => {
      const name = o.clients?.razao_social ?? '—';
      const cur = map.get(name) ?? { name, count: 0, value: 0 };
      cur.count += 1;
      cur.value += o.approved_value ?? 0;
      map.set(name, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.value - a.value).slice(0, 5);
  }, [filteredOrders]);

  const panelMotion = reduced
    ? {}
    : { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45 } };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <div className="w-8 h-8 border-2 border-brass-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6 min-h-full bg-navy-950">
      {/* Header Torre de Controle */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Radio size={16} className="text-brass-500 animate-pulse" />
            <span className="text-[11px] uppercase tracking-[0.2em] text-brass-500 font-medium">Torre de Controle</span>
          </div>
          <h1 className="page-title text-glow-lime">Dashboard Operacional</h1>
          <p className="page-subtitle">
            Visão em tempo real da frota, OS e financeiro contratual
            {hasFilters && (
              <span className="ml-2 text-brass-500">· filtros ativos</span>
            )}
          </p>
        </div>
        <div className="flex gap-3 flex-wrap items-end">
          <div className="min-w-[140px]">
            <label className="text-[10px] uppercase tracking-wider text-steel-400 mb-1 block">Status contrato</label>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="form-select text-sm py-2">
              <option value="all">Todos status</option>
              {Object.entries(CONTRACT_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="min-w-[160px]">
            <label className="text-[10px] uppercase tracking-wider text-steel-400 mb-1 block">Cliente</label>
            <select value={filterClient} onChange={(e) => setFilterClient(e.target.value)} className="form-select text-sm py-2">
              <option value="all">Todos clientes</option>
              {clientOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </div>
          {(filterStatus !== 'all' || filterClient !== 'all') && (
            <button onClick={() => { setFilterStatus('all'); setFilterClient('all'); }} className="btn-secondary text-xs h-9 px-3 flex items-center gap-1">
              <X size={13} /> Limpar
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div ref={kpiRef} className="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-4">
        <KpiCard label="OS em Andamento" value={kpis.osAbertas} icon={<Clock size={18} />} accent="lime" />
        <KpiCard label="Frota Total" value={kpis.frotaTotal} icon={<Truck size={18} />} accent="steel" />
        <KpiCard label="OS Faturadas" value={kpis.osFaturadas} icon={<CheckCircle size={18} />} accent="green" />
        <KpiCard label="Valor Faturado" value={kpis.valorFaturado} icon={<DollarSign size={18} />} format="currency" accent="purple" />
        <KpiCard
          label={kpis.kpi5Label}
          value={kpis.kpi5Value}
          icon={<TrendingUp size={18} />}
          format={kpis.kpi5Format}
          suffix={kpis.kpi5Format === 'number' ? 'dias' : undefined}
          accent="lime"
        />
      </div>

      {(preventiveStats.overdue > 0 || preventiveStats.due_soon > 0) && (
        <div className="grid grid-cols-2 gap-3 md:gap-4">
          <KpiCard label="Preventiva Atrasada" value={preventiveStats.overdue} icon={<Wrench size={18} />} accent="steel" />
          <KpiCard label="Preventiva Vencendo" value={preventiveStats.due_soon} icon={<Calendar size={18} />} accent="lime" />
        </div>
      )}

      {/* Resumo do dia — Meu Negócio */}
      <motion.div {...panelMotion} className="card p-4 md:p-5 border border-brass-500/20">
        <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4 flex items-center gap-2">
          <Calendar size={14} className="text-brass-500" />
          Resumo do dia — Meu Negócio
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-lg bg-navy-800/50 p-4">
            <p className="text-xs text-steel-400 mb-2">Compromissos hoje</p>
            {todayAppointments.length === 0 ? (
              <p className="text-sm text-steel-500">Nenhum compromisso.</p>
            ) : (
              <ul className="space-y-1.5">
                {todayAppointments.slice(0, 4).map((a) => (
                  <li key={a.id} className="text-sm text-fog-100 flex justify-between gap-2">
                    <span className="truncate">{a.title}</span>
                    <span className="text-steel-500 text-xs whitespace-nowrap">
                      {new Date(a.starts_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </li>
                ))}
                {todayAppointments.length > 4 && (
                  <li className="text-xs text-steel-500">+{todayAppointments.length - 4} mais</li>
                )}
              </ul>
            )}
          </div>
          <div className="rounded-lg bg-navy-800/50 p-4">
            <p className="text-xs text-steel-400 mb-2">Pedidos aguardando resposta</p>
            <p className="text-3xl font-bold text-accent-orange">{directOrdersSummary.awaiting}</p>
            <p className="text-xs text-steel-500 mt-1">Orçamentos enviados sem retorno</p>
          </div>
          <div className="rounded-lg bg-navy-800/50 p-4">
            <p className="text-xs text-steel-400 mb-2">A receber (pedidos avulsos)</p>
            <p className="text-2xl font-bold text-emerald-400">{formatCurrency(directOrdersSummary.toReceive)}</p>
            <p className="text-xs text-steel-500 mt-1">Aprovados, em execução ou concluídos</p>
          </div>
        </div>
      </motion.div>

      {/* Funil Financeiro — cards KPI */}
      <motion.div {...panelMotion} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider flex items-center gap-2">
            <DollarSign size={14} className="text-brass-500 shrink-0" />
            Funil Financeiro
          </h3>
          <div className="flex items-center bg-navy-800 rounded-lg p-0.5 gap-0.5 border border-steel-600/20 shrink-0">
            <button
              onClick={() => { setViewMode('global'); setSelectedContract(null); }}
              className={`px-2.5 py-1 rounded text-[10px] font-medium transition-all ${viewMode === 'global' ? 'bg-brass-500 text-white' : 'text-steel-400'}`}
            >
              Global
            </button>
            <button
              onClick={() => setViewMode('individual')}
              className={`px-2.5 py-1 rounded text-[10px] font-medium transition-all ${viewMode === 'individual' ? 'bg-brass-500 text-white' : 'text-steel-400'}`}
            >
              Contrato
            </button>
          </div>
        </div>

        {viewMode === 'global' && (
          <FinancialFunnelKpis data={scopedFinancial} aggregate />
        )}

        {viewMode === 'individual' && (
          <div className="dashboard-panel space-y-4">
            {selectedContract ? (
              <>
                <button onClick={() => setSelectedContract(null)} className="text-xs text-brass-500 hover:underline">
                  ← Voltar
                </button>
                <ContractFinancialPanel
                  contract={selectedContract}
                  clientName={selectedContract.clients?.razao_social}
                />
              </>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {filteredContracts.slice(0, 8).map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setSelectedContract(c)}
                    className="w-full text-left p-3 rounded-lg bg-navy-800/60 border border-steel-600/20 hover:border-brass-500/30 transition-colors"
                  >
                    <span className="font-mono text-[10px] text-brass-500">{c.contract_number}</span>
                    <p className="text-xs text-fog-100 truncate mt-0.5">{c.clients?.razao_social}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </motion.div>

      {/* Charts grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 min-w-0">
        <motion.div {...panelMotion} className="xl:col-span-7 dashboard-panel min-w-0">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider">Evolução Mensal de OS</h3>
            <div className="flex gap-3 text-[10px] text-steel-400">
              <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-brass-500 inline-block" /> Concluídas</span>
              <span className="flex items-center gap-1"><span className="w-3 h-0.5 bg-accent-purple inline-block" style={{ borderTop: '1px dashed' }} /> Total</span>
            </div>
          </div>
          <OsTrendChart data={trendData} />
        </motion.div>

        <motion.div {...panelMotion} transition={{ delay: 0.05 }} className="xl:col-span-5 dashboard-panel">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4">SLA / Conclusão no Prazo</h3>
          <div className="flex items-center justify-around gap-4">
            <DonutChart
              data={osStatusDonut}
              centerValue={`${completionPct}%`}
              centerLabel="Concluídas"
            />
          </div>
        </motion.div>

        <motion.div {...panelMotion} transition={{ delay: 0.1 }} className="xl:col-span-4 dashboard-panel">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4">OS por Status</h3>
          <DonutChart data={osStatusDonut} size={120} strokeWidth={18} />
        </motion.div>

        <motion.div {...panelMotion} transition={{ delay: 0.12 }} className="xl:col-span-4 dashboard-panel">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4">Mix de Frota</h3>
          <DonutChart
            data={fleetDonut}
            size={120}
            strokeWidth={18}
            centerValue={String(kpis.frotaTotal)}
            centerLabel="Ativos"
          />
        </motion.div>

        <motion.div {...panelMotion} transition={{ delay: 0.13 }} className="xl:col-span-8 dashboard-panel">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4">
            Frota por Cliente
          </h3>
          {fleetByClientRows.length === 0 ? (
            <p className="text-steel-500 text-sm text-center py-6">Nenhuma frota cadastrada</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-divider">
                <thead>
                  <tr className="bg-navy-800/50 border-b border-steel-600/15">
                    <th className="text-left px-3 py-2 text-[10px] font-semibold text-steel-400 uppercase">Cliente</th>
                    <th className="text-right px-3 py-2 text-[10px] font-semibold text-steel-400 uppercase">Veíc.</th>
                    <th className="text-right px-3 py-2 text-[10px] font-semibold text-steel-400 uppercase">Emb.</th>
                    <th className="text-right px-3 py-2 text-[10px] font-semibold text-steel-400 uppercase">Máq.</th>
                    <th className="text-right px-3 py-2 text-[10px] font-semibold text-steel-400 uppercase">Aer.</th>
                    <th className="text-right px-3 py-2 text-[10px] font-semibold text-steel-400 uppercase">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {fleetByClientRows.map((row) => (
                    <tr
                      key={row.id}
                      className="table-row-hover cursor-pointer"
                      onClick={() => setFilterClient(row.id)}
                    >
                      <td className="px-3 py-2.5 text-fog-100 font-medium">{row.name}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-steel-300">{row.vehicles}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-steel-300">{row.vessels}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-steel-300">{row.machines}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-steel-300">{row.aircraft}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-brass-400 font-semibold">{row.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[10px] text-steel-500 mt-3">Clique em um cliente para filtrar o dashboard pela frota dele.</p>
        </motion.div>

        <motion.div {...panelMotion} transition={{ delay: 0.14 }} className="xl:col-span-4 dashboard-panel">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4">Top Clientes</h3>
          <div className="space-y-2">
            {topClients.length === 0 ? (
              <p className="text-steel-500 text-sm text-center py-6">Sem dados</p>
            ) : topClients.map((c, i) => (
              <div key={c.name} className="flex items-center gap-3 py-2 border-b border-steel-600/15 last:border-0">
                <span className="w-6 h-6 rounded-lg bg-brass-500/15 text-brass-500 text-xs font-mono flex items-center justify-center">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-fog-100 truncate">{c.name}</p>
                  <p className="text-[10px] text-steel-400">{c.count} OS</p>
                </div>
                <span className="font-mono text-xs text-fog-200">{formatCurrency(c.value)}</span>
              </div>
            ))}
          </div>
        </motion.div>

        <motion.div {...panelMotion} transition={{ delay: 0.16 }} className="xl:col-span-12 dashboard-panel min-w-0">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4">Volume por Credenciado</h3>
          <CredenciadoBarChart data={credenciadoBars} />
        </motion.div>
      </div>

      {/* OS Recentes */}
      <motion.div {...panelMotion} transition={{ delay: 0.2 }} className="dashboard-panel overflow-hidden p-0" data-testid="gestor-recent-os">
        <div className="px-5 py-4 border-b border-steel-600/20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList size={16} className="text-brass-500" />
            <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider">Ordens de Serviço Recentes</h3>
          </div>
          <span className="text-xs text-steel-400">{filteredOrders.length} total</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm table-divider">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/15">
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-400 uppercase tracking-wider">OS</th>
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-400 uppercase tracking-wider">Título</th>
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-400 uppercase tracking-wider">Cliente</th>
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-400 uppercase tracking-wider">Status</th>
                <th className="text-right px-5 py-3 text-[10px] font-semibold text-steel-400 uppercase tracking-wider">Valor</th>
              </tr>
            </thead>
            <tbody>
              {recentOS.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-8 text-center text-steel-500 text-sm">Nenhuma ordem cadastrada</td></tr>
              ) : recentOS.map((os) => (
                <tr key={os.os_number} className="table-row-hover">
                  <td className="px-5 py-3 font-mono text-xs text-brass-500">{os.os_number}</td>
                  <td className="px-5 py-3 font-medium text-fog-100 max-w-xs truncate">{os.title}</td>
                  <td className="px-5 py-3 text-steel-400 max-w-xs truncate">{os.clients?.razao_social ?? '—'}</td>
                  <td className="px-5 py-3">
                    <span className={`badge ${OS_STATUS_COLORS[os.status] ?? 'bg-steel-600/10 text-steel-400'}`}>
                      {OS_STATUS_LABELS[os.status] ?? os.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-medium text-fog-100">
                    {os.approved_value > 0 ? formatCurrency(os.approved_value) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredOrders.length > RECENT_OS_PAGE_SIZE && (
          <div className="px-5 py-3 border-t border-steel-600/20 flex items-center justify-between gap-3">
            <span className="text-xs text-steel-400">
              Página {recentOsPageSafe + 1} de {recentOsTotalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={recentOsPageSafe === 0}
                onClick={() => setRecentOsPage((p) => Math.max(0, p - 1))}
                className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40"
                data-testid="gestor-recent-os-prev"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={recentOsPageSafe >= recentOsTotalPages - 1}
                onClick={() => setRecentOsPage((p) => Math.min(recentOsTotalPages - 1, p + 1))}
                className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40"
                data-testid="gestor-recent-os-next"
              >
                Próxima
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
