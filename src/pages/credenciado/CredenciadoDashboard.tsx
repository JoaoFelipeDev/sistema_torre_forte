import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, CheckCircle, ClipboardList, Clock, DollarSign, Radio, RefreshCw, TrendingUp,
} from 'lucide-react';
import gsap from 'gsap';
import { motion } from 'motion/react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Budget, ServiceOrder } from '../../types';
import { fetchCredenciadoServiceOrders } from '../../lib/credenciado-os';
import {
  BUDGET_STATUS_COLORS, BUDGET_STATUS_LABELS, OS_STATUS_COLORS, OS_STATUS_LABELS,
  formatCurrency, formatDate,
} from '../../lib/utils';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import KpiCard from '../../components/dashboard/KpiCard';
import DonutChart from '../../components/dashboard/DonutChart';
import OsTrendChart from '../../components/dashboard/OsTrendChart';
import {
  OPEN_STATUSES, DONE_STATUSES,
  buildOsTrendData, buildStatusDonut, buildLabeledDonut, completionPercent, computeLeadOrCompletion,
} from '../../lib/dashboard-charts';
import HorizontalScrollArea from '../../components/ui/HorizontalScrollArea';

type OsKpiFilter = 'all' | 'andamento' | 'orcamento' | 'concluidas' | 'aprovado';

const FILTER_TITLES: Record<OsKpiFilter, string> = {
  all: 'Solicitações Recentes',
  andamento: 'OS em Andamento',
  orcamento: 'Aguardando Orçamento',
  concluidas: 'OS Concluídas',
  aprovado: 'OS com valor aprovado',
};

export default function CredenciadoDashboard() {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [osFilter, setOsFilter] = useState<OsKpiFilter>('all');
  const kpiRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!profile) return;
    if (!profile.credenciado_id) {
      setLoading(false);
      return;
    }
    loadData();
    const interval = setInterval(loadData, 30000);
    return () => clearInterval(interval);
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
    const credenciadoId = profile?.credenciado_id;
    if (!credenciadoId) return;
    const [os, b] = await Promise.all([
      fetchCredenciadoServiceOrders(credenciadoId),
      supabase
        .from('budgets')
        .select('*, service_orders:service_orders!budgets_service_order_id_fkey(os_number, title)')
        .eq('credenciado_id', credenciadoId)
        .order('created_at', { ascending: false }),
    ]);
    setOrders(os.orders as ServiceOrder[]);
    setBudgets((b.data ?? []) as Budget[]);
    setLastUpdated(new Date());
    setLoading(false);
  }

  const aguardandoOrcamento = useMemo(
    () => orders.filter((o) => o.status === 'aguardando_orcamento'),
    [orders],
  );
  const emExecucao = useMemo(
    () => orders.filter((o) => ['aprovada', 'em_execucao', 'aguardando_liberacao'].includes(o.status)),
    [orders],
  );
  const finalizadas = useMemo(
    () => orders.filter((o) => DONE_STATUSES.includes(o.status)),
    [orders],
  );
  const budgetsAprovados = useMemo(
    () => budgets.filter((b) => b.status === 'aprovado'),
    [budgets],
  );
  const totalAprovado = useMemo(
    () => budgetsAprovados.reduce((s, b) => s + (b.total_value ?? 0), 0),
    [budgetsAprovados],
  );
  const pendentes = useMemo(
    () => budgets.filter((b) => b.status === 'pendente'),
    [budgets],
  );

  const lead = useMemo(() => computeLeadOrCompletion(orders), [orders]);
  const trendData = useMemo(() => buildOsTrendData(orders), [orders]);
  const osStatusDonut = useMemo(() => buildStatusDonut(orders), [orders]);
  const budgetDonut = useMemo(
    () => buildLabeledDonut(budgets, BUDGET_STATUS_LABELS),
    [budgets],
  );
  const completionPct = useMemo(() => completionPercent(orders), [orders]);
  const osEmAndamentoList = useMemo(
    () => orders.filter((o) => OPEN_STATUSES.includes(o.status)),
    [orders],
  );
  const osAprovadasList = useMemo(
    () => orders.filter((o) => (o.approved_value ?? 0) > 0),
    [orders],
  );

  const filteredOrders = useMemo(() => {
    switch (osFilter) {
      case 'andamento':
        return osEmAndamentoList;
      case 'orcamento':
        return aguardandoOrcamento;
      case 'concluidas':
        return finalizadas;
      case 'aprovado':
        return osAprovadasList;
      default:
        return orders;
    }
  }, [osFilter, orders, osEmAndamentoList, aguardandoOrcamento, finalizadas, osAprovadasList]);

  const tableOrders = osFilter === 'all' ? filteredOrders.slice(0, 12) : filteredOrders;

  function toggleFilter(next: OsKpiFilter) {
    setOsFilter((cur) => (cur === next ? 'all' : next));
  }

  const panelMotion = reduced
    ? {}
    : { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45 } };

  if (!profile?.credenciado_id) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <div className="text-center max-w-md space-y-2">
          <p className="text-steel-400 text-sm">Sua conta não está vinculada a um credenciado.</p>
          <p className="text-steel-500 text-xs">Peça ao gestor para vincular seu perfil a um credenciado no sistema.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <div className="flex flex-col items-center gap-3 text-steel-400">
          <div className="w-8 h-8 border-2 border-brass-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm">Carregando...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6 min-h-full bg-navy-950">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Radio size={16} className="text-brass-500 animate-pulse" />
            <span className="text-[11px] uppercase tracking-[0.2em] text-brass-500 font-medium">Painel do Credenciado</span>
          </div>
          <h1 className="page-title text-ink">Meu Painel</h1>
          <p className="page-subtitle">
            Solicitações, orçamentos e execução em tempo real
            <span className="text-steel-500">
              {' '}· atualizado às {lastUpdated.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </p>
        </div>
        <button type="button" onClick={loadData} className="btn-secondary gap-1.5 text-sm shrink-0">
          <RefreshCw size={15} /> Atualizar
        </button>
      </div>

      {aguardandoOrcamento.length > 0 && (
        <div className="bg-accent-orange/10 border border-accent-orange/30 rounded-xl px-5 py-4 flex items-start gap-3">
          <AlertCircle size={18} className="text-accent-orange flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-ink">
              {aguardandoOrcamento.length} OS aguardando seu orçamento
            </p>
            <p className="text-xs text-ink/90 mt-0.5">
              Acesse &quot;Solicitações&quot; para enviar os orçamentos pendentes.
            </p>
          </div>
        </div>
      )}

      {emExecucao.length > 0 && (
        <div className="bg-brass-500/10 border border-brass-500/30 rounded-xl px-5 py-4 flex items-start gap-3">
          <CheckCircle size={18} className="text-brass-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-ink">
              {emExecucao.length} OS aprovada{emExecucao.length > 1 ? 's' : ''} — execute o serviço
            </p>
            <p className="text-xs text-ink-muted mt-0.5">
              Acesse &quot;Solicitações&quot; para iniciar ou finalizar a execução.
            </p>
          </div>
        </div>
      )}

      <div ref={kpiRef} className="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-4">
        <KpiCard
          label="OS em Andamento"
          value={osEmAndamentoList.length}
          icon={<ClipboardList size={18} />}
          accent="lime"
          onClick={() => toggleFilter('andamento')}
          selected={osFilter === 'andamento'}
          testId="credenciado-kpi-andamento"
        />
        <KpiCard
          label="Aguard. Orçamento"
          value={aguardandoOrcamento.length}
          icon={<Clock size={18} />}
          accent="orange"
          onClick={() => toggleFilter('orcamento')}
          selected={osFilter === 'orcamento'}
          testId="credenciado-kpi-orcamento"
        />
        <KpiCard
          label="Concluídas"
          value={finalizadas.length}
          icon={<CheckCircle size={18} />}
          accent="green"
          onClick={() => toggleFilter('concluidas')}
          selected={osFilter === 'concluidas'}
          testId="credenciado-kpi-concluidas"
        />
        <KpiCard
          label="Total Aprovado"
          value={totalAprovado}
          icon={<DollarSign size={18} />}
          format="currency"
          accent="purple"
          onClick={() => toggleFilter('aprovado')}
          selected={osFilter === 'aprovado'}
          testId="credenciado-kpi-aprovado"
        />
        <KpiCard
          label={lead.label}
          value={lead.value}
          icon={<TrendingUp size={18} />}
          format={lead.format}
          suffix={lead.suffix}
          accent="lime"
        />
      </div>

      <div className="dashboard-panel overflow-hidden !p-0" data-testid="credenciado-recent-os">
        <div className="px-5 py-4 border-b border-steel-600/10 flex items-center justify-between gap-3">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider">
            {FILTER_TITLES[osFilter]}
          </h3>
          <div className="flex items-center gap-3">
            {osFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setOsFilter('all')}
                className="text-xs text-brass-500 hover:underline"
              >
                Limpar filtro
              </button>
            )}
            <span className="text-xs text-steel-500">
              {tableOrders.length}{osFilter === 'all' && orders.length > tableOrders.length ? ` de ${orders.length}` : ''}
            </span>
          </div>
        </div>
        <HorizontalScrollArea>
          <table className="w-full min-w-[720px] text-sm table-divider">
            <thead>
              <tr className="bg-navy-800 border-b border-steel-600/10">
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">OS</th>
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">Serviço</th>
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">Status</th>
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">Data</th>
                <th className="text-right px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">Valor</th>
              </tr>
            </thead>
            <tbody>
              {tableOrders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-steel-500">
                    {osFilter === 'all' ? 'Nenhuma solicitação ainda.' : 'Nenhuma OS neste filtro.'}
                  </td>
                </tr>
              ) : (
                tableOrders.map((o) => (
                  <tr key={o.id} className="table-row-hover">
                    <td className="px-5 py-3 os-ref text-xs">{o.os_number}</td>
                    <td className="px-5 py-3 font-medium text-fog-100 max-w-xs truncate">{o.title}</td>
                    <td className="px-5 py-3"><span className={`badge ${OS_STATUS_COLORS[o.status]}`}>{OS_STATUS_LABELS[o.status]}</span></td>
                    <td className="px-5 py-3 text-steel-500 text-xs">{formatDate(o.opened_at)}</td>
                    <td className="px-5 py-3 text-right font-mono font-medium text-fog-100">
                      {(o.approved_value ?? 0) > 0 ? formatCurrency(o.approved_value) : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </HorizontalScrollArea>
      </div>

      {pendentes.length > 0 && (
        <div className="bg-accent-orange/10 border border-accent-orange/30 rounded-xl px-5 py-4 flex items-center gap-3">
          <Clock size={18} className="text-accent-orange flex-shrink-0" />
          <p className="text-sm text-ink">
            <span className="font-bold">{pendentes.length} orçamento{pendentes.length > 1 ? 's' : ''}</span>
            {' '}aguardando aprovação.
          </p>
        </div>
      )}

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

        <motion.div {...panelMotion} className="xl:col-span-6 dashboard-panel">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4">OS por Status</h3>
          <DonutChart data={osStatusDonut} size={120} strokeWidth={18} />
        </motion.div>

        <motion.div {...panelMotion} className="xl:col-span-6 dashboard-panel">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider mb-4">Orçamentos por Status</h3>
          <DonutChart
            data={budgetDonut}
            size={120}
            strokeWidth={18}
            centerValue={String(budgets.length)}
            centerLabel="Total"
          />
        </motion.div>
      </div>

      <div className="dashboard-panel overflow-hidden !p-0">
        <div className="px-5 py-4 border-b border-steel-600/10 flex items-center justify-between">
          <h3 className="text-xs font-display font-semibold text-fog-100 uppercase tracking-wider">Orçamentos Recentes</h3>
          <span className="text-xs text-steel-500">{budgets.length} total</span>
        </div>
        <HorizontalScrollArea>
          <table className="w-full min-w-[640px] text-sm table-divider">
            <thead>
              <tr className="bg-navy-800 border-b border-steel-600/10">
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">OS</th>
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">Status</th>
                <th className="text-left px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">Enviado em</th>
                <th className="text-right px-5 py-3 text-[10px] font-semibold text-steel-500 uppercase tracking-wider">Total</th>
              </tr>
            </thead>
            <tbody>
              {budgets.length === 0 ? (
                <tr><td colSpan={4} className="px-5 py-10 text-center text-steel-500">Nenhum orçamento enviado ainda.</td></tr>
              ) : (
                budgets.slice(0, 8).map((b) => (
                  <tr key={b.id} className="table-row-hover">
                    <td className="px-5 py-3 os-ref text-xs">{b.service_orders?.os_number ?? '-'}</td>
                    <td className="px-5 py-3"><span className={`badge ${BUDGET_STATUS_COLORS[b.status]}`}>{BUDGET_STATUS_LABELS[b.status]}</span></td>
                    <td className="px-5 py-3 text-steel-500 text-xs">{formatDate(b.submitted_at ?? b.created_at)}</td>
                    <td className="px-5 py-3 text-right font-mono font-bold text-fog-100">{formatCurrency(b.total_value ?? 0)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </HorizontalScrollArea>
      </div>
    </div>
  );
}
