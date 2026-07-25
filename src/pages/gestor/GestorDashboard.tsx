import { useEffect, useState, useMemo } from 'react';
import {
  AlertTriangle, Anchor, Car, CheckCircle,
  Clock, ClipboardList, DollarSign, FileText, TrendingUp, Users, X,
  ArrowRight, ShieldAlert,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatCurrency, formatDate, CONTRACT_STATUS_LABELS } from '../../lib/utils';
import { Client, Contract } from '../../types';

interface ContractWithClient extends Contract {
  clients: Client;
}

interface RecentOS {
  os_number: string;
  title: string;
  status: string;
  approved_value: number;
  clients?: { razao_social: string };
}

// ── Financial logic (single source of truth) ──────────────────────────────
// saldo_contrato   = total_value - committed_value   (empenho abate do contrato)
// saldo_execucao   = committed_value - executed_value (executado nunca > empenhado)
// executed MUST NOT exceed committed — alert if violated
function calcContract(c: Contract) {
  const committed = c.committed_value ?? 0;
  const executed  = c.executed_value  ?? 0;
  const total     = c.total_value     ?? 0;
  const saldoContrato  = total - committed;
  const saldoExecucao  = committed - executed;
  const execOverflow   = executed > committed;
  const pctCommitted   = total > 0 ? Math.min(100, (committed / total) * 100) : 0;
  const pctExecuted    = committed > 0 ? Math.min(100, (executed / committed) * 100) : 0;
  return { committed, executed, total, saldoContrato, saldoExecucao, execOverflow, pctCommitted, pctExecuted };
}

const STATUS_COLORS: Record<string, string> = {
  aberta: 'bg-blue-100 text-blue-700',
  em_analise: 'bg-yellow-100 text-yellow-700',
  aguardando_diagnostico: 'bg-orange-100 text-orange-700',
  aguardando_orcamento: 'bg-orange-100 text-orange-700',
  aguardando_aprovacao: 'bg-amber-100 text-amber-700',
  aprovada: 'bg-emerald-100 text-emerald-700',
  em_execucao: 'bg-cyan-100 text-cyan-700',
  finalizada: 'bg-green-100 text-green-700',
  faturada: 'bg-teal-100 text-teal-700',
  paga: 'bg-green-100 text-green-800',
  cancelada: 'bg-gray-100 text-gray-600',
  reprovada: 'bg-red-100 text-red-700',
};

const STATUS_LABELS: Record<string, string> = {
  aberta: 'Aberta', em_analise: 'Em Análise', aguardando_diagnostico: 'Aguard. Diagnóstico',
  aguardando_orcamento: 'Aguard. Orçamento', aguardando_aprovacao: 'Aguard. Aprovação',
  aprovada: 'Aprovada', em_execucao: 'Em Execução', finalizada: 'Finalizada',
  faturada: 'Faturada', paga: 'Paga', cancelada: 'Cancelada', reprovada: 'Reprovada',
};

const CONTRACT_STATUS_COLORS: Record<string, string> = {
  ativo: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  encerrado: 'bg-gray-100 text-gray-500 border-gray-200',
  suspenso: 'bg-amber-50 text-amber-700 border-amber-200',
  em_renovacao: 'bg-blue-50 text-blue-700 border-blue-200',
};

// ── Individual contract card ───────────────────────────────────────────────
function ContractCard({ contract }: { contract: ContractWithClient }) {
  const { committed, executed, total, saldoContrato, saldoExecucao, execOverflow, pctCommitted, pctExecuted } = calcContract(contract);

  return (
    <div className={`card p-5 flex flex-col gap-4 hover:shadow-md transition-shadow ${execOverflow ? 'ring-2 ring-red-400' : ''}`}>
      {/* Alert banner */}
      {execOverflow && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 -mb-1">
          <ShieldAlert size={15} className="text-red-500 flex-shrink-0" />
          <p className="text-xs font-semibold text-red-600">Executado ultrapassa o empenhado neste contrato</p>
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
              {contract.contract_number}
            </span>
            <span className={`badge border text-xs ${CONTRACT_STATUS_COLORS[contract.status] ?? 'bg-gray-100 text-gray-600 border-gray-200'}`}>
              {CONTRACT_STATUS_LABELS[contract.status] ?? contract.status}
            </span>
          </div>
          <p className="font-semibold text-gray-900 mt-1.5 truncate">{contract.clients?.razao_social ?? '-'}</p>
          {contract.cost_center && <p className="text-xs text-gray-400 mt-0.5">CC: {contract.cost_center}</p>}
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-[11px] text-gray-400 uppercase tracking-wide">Vigência</p>
          <p className="text-xs text-gray-600 font-medium whitespace-nowrap">
            {formatDate(contract.start_date)} – {formatDate(contract.end_date)}
          </p>
        </div>
      </div>

      {/* Flow: Contratado → Empenhado → Executado */}
      <div className="grid grid-cols-3 gap-2">
        {/* Contratado */}
        <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
          <p className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold mb-1">Contratado</p>
          <p className="text-sm font-bold text-slate-800">{formatCurrency(total)}</p>
        </div>
        {/* Arrow + Empenhado */}
        <div className="relative bg-amber-50 rounded-xl p-3 border border-amber-100">
          <span className="absolute -left-2 top-1/2 -translate-y-1/2 bg-white border border-gray-200 rounded-full w-4 h-4 flex items-center justify-center">
            <ArrowRight size={9} className="text-gray-400" />
          </span>
          <p className="text-[10px] uppercase tracking-wide text-amber-600 font-semibold mb-1">Empenhado</p>
          <p className="text-sm font-bold text-amber-700">{formatCurrency(committed)}</p>
        </div>
        {/* Arrow + Executado */}
        <div className={`relative rounded-xl p-3 border ${execOverflow ? 'bg-red-50 border-red-200' : 'bg-blue-50 border-blue-100'}`}>
          <span className="absolute -left-2 top-1/2 -translate-y-1/2 bg-white border border-gray-200 rounded-full w-4 h-4 flex items-center justify-center">
            <ArrowRight size={9} className="text-gray-400" />
          </span>
          <p className={`text-[10px] uppercase tracking-wide font-semibold mb-1 ${execOverflow ? 'text-red-600' : 'text-blue-600'}`}>Executado</p>
          <p className={`text-sm font-bold ${execOverflow ? 'text-red-700' : 'text-blue-700'}`}>{formatCurrency(executed)}</p>
        </div>
      </div>

      {/* Saldos */}
      <div className="grid grid-cols-2 gap-2">
        <div className={`rounded-xl p-3 border ${saldoContrato < 0 ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-100'}`}>
          <p className="text-[10px] uppercase tracking-wide text-gray-500 font-semibold mb-0.5">Saldo do Contrato</p>
          <p className="text-[10px] text-gray-400 mb-1">Contratado − Empenhado</p>
          <p className={`text-sm font-bold ${saldoContrato < 0 ? 'text-red-600' : 'text-gray-800'}`}>{formatCurrency(saldoContrato)}</p>
        </div>
        <div className={`rounded-xl p-3 border ${saldoExecucao < 0 ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-100'}`}>
          <p className="text-[10px] uppercase tracking-wide text-gray-500 font-semibold mb-0.5">Saldo p/ Execução</p>
          <p className="text-[10px] text-gray-400 mb-1">Empenhado − Executado</p>
          <p className={`text-sm font-bold ${saldoExecucao < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{formatCurrency(saldoExecucao)}</p>
        </div>
      </div>

      {/* Progress bars */}
      <div className="space-y-2.5">
        {/* Empenho sobre contrato */}
        <div>
          <div className="flex justify-between text-[10px] text-gray-500 mb-1">
            <span>Empenho sobre contrato</span>
            <span className={`font-semibold ${pctCommitted > 85 ? 'text-red-600' : pctCommitted > 70 ? 'text-amber-600' : 'text-gray-600'}`}>
              {pctCommitted.toFixed(1)}%
            </span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-1.5">
            <div
              className={`h-1.5 rounded-full transition-all duration-500 ${pctCommitted > 85 ? 'bg-red-500' : pctCommitted > 70 ? 'bg-amber-400' : 'bg-amber-500'}`}
              style={{ width: `${pctCommitted}%` }}
            />
          </div>
        </div>
        {/* Execução sobre empenho */}
        <div>
          <div className="flex justify-between text-[10px] text-gray-500 mb-1">
            <span>Execução sobre empenho</span>
            <span className={`font-semibold ${execOverflow ? 'text-red-600' : pctExecuted > 85 ? 'text-amber-600' : 'text-gray-600'}`}>
              {pctExecuted.toFixed(1)}%
            </span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-1.5">
            <div
              className={`h-1.5 rounded-full transition-all duration-500 ${execOverflow ? 'bg-red-500' : pctExecuted > 85 ? 'bg-amber-400' : 'bg-blue-500'}`}
              style={{ width: `${Math.min(100, pctExecuted)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Faturado / Pago (opcional) */}
      {((contract.invoiced_value ?? 0) > 0 || (contract.paid_value ?? 0) > 0) && (
        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-gray-100">
          <div>
            <p className="text-[10px] text-gray-400">Faturado</p>
            <p className="text-xs font-semibold text-teal-700">{formatCurrency(contract.invoiced_value ?? 0)}</p>
          </div>
          <div>
            <p className="text-[10px] text-gray-400">Pago</p>
            <p className="text-xs font-semibold text-green-700">{formatCurrency(contract.paid_value ?? 0)}</p>
          </div>
        </div>
      )}

      {contract.notes && (
        <p className="text-[11px] text-gray-400 border-t border-gray-100 pt-2 line-clamp-2">{contract.notes}</p>
      )}
    </div>
  );
}

// ── Dashboard ──────────────────────────────────────────────────────────────
type ViewMode = 'global' | 'individual';

export default function GestorDashboard() {
  const [recentOS, setRecentOS] = useState<RecentOS[]>([]);
  const [contracts, setContracts] = useState<ContractWithClient[]>([]);
  const [counts, setCounts] = useState({ clients: 0, vehicles: 0, vessels: 0, credenciados: 0 });
  const [osCounts, setOsCounts] = useState({ aberta: 0, emExecucao: 0, finalizada: 0, cancelada: 0 });
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('global');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterClient, setFilterClient] = useState('all');

  useEffect(() => { loadDashboard(); }, []);

  async function loadDashboard() {
    setLoading(true);
    const [clients, contractsRes, vehicles, vessels, credenciados, orders] = await Promise.all([
      supabase.from('clients').select('id').eq('status', 'ativo'),
      supabase.from('contracts').select('*, clients(*)').order('created_at', { ascending: false }),
      supabase.from('vehicles').select('id'),
      supabase.from('vessels').select('id'),
      supabase.from('credenciados').select('id').eq('status', 'ativo'),
      supabase.from('service_orders').select('status, approved_value, os_number, title, clients(razao_social)').order('created_at', { ascending: false }),
    ]);

    setContracts((contractsRes.data ?? []) as ContractWithClient[]);
    setCounts({
      clients: clients.data?.length ?? 0,
      vehicles: vehicles.data?.length ?? 0,
      vessels: vessels.data?.length ?? 0,
      credenciados: credenciados.data?.length ?? 0,
    });
    const os = orders.data ?? [];
    setOsCounts({
      aberta: os.filter((o) => ['aberta','em_analise','aguardando_diagnostico','aguardando_orcamento','aguardando_aprovacao'].includes(o.status)).length,
      emExecucao: os.filter((o) => ['aprovada','em_execucao'].includes(o.status)).length,
      finalizada: os.filter((o) => ['finalizada','faturada','paga'].includes(o.status)).length,
      cancelada: os.filter((o) => ['cancelada','reprovada'].includes(o.status)).length,
    });
    setRecentOS(os.slice(0, 8) as unknown as RecentOS[]);
    setLoading(false);
  }

  // ── Global financial totals ────────────────────────────────────────────
  const globalFinancial = useMemo(() => {
    const activeContracts = contracts.filter((c) => c.status === 'ativo');
    const totalContrato  = activeContracts.reduce((s, c) => s + (c.total_value      ?? 0), 0);
    const totalEmpenhado = activeContracts.reduce((s, c) => s + (c.committed_value  ?? 0), 0);
    const totalExecutado = activeContracts.reduce((s, c) => s + (c.executed_value   ?? 0), 0);
    const saldoContrato  = totalContrato - totalEmpenhado;
    const saldoExecucao  = totalEmpenhado - totalExecutado;
    const pctEmpenhado   = totalContrato  > 0 ? Math.min(100, (totalEmpenhado / totalContrato) * 100)  : 0;
    const pctExecutado   = totalEmpenhado > 0 ? Math.min(100, (totalExecutado / totalEmpenhado) * 100) : 0;
    const overflowCount  = activeContracts.filter((c) => (c.executed_value ?? 0) > (c.committed_value ?? 0)).length;
    return { totalContrato, totalEmpenhado, totalExecutado, saldoContrato, saldoExecucao, pctEmpenhado, pctExecutado, overflowCount, count: activeContracts.length };
  }, [contracts]);

  const clientOptions = useMemo(() => {
    const seen = new Map<string, string>();
    contracts.forEach((c) => { if (c.clients?.razao_social) seen.set(c.client_id, c.clients.razao_social); });
    return Array.from(seen.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [contracts]);

  const filteredContracts = useMemo(() => contracts.filter((c) => {
    if (filterStatus !== 'all' && c.status !== filterStatus) return false;
    if (filterClient !== 'all' && c.client_id !== filterClient) return false;
    return true;
  }), [contracts, filterStatus, filterClient]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <div className="flex flex-col items-center gap-3 text-gray-500">
          <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm">Carregando dashboard...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 text-sm mt-0.5">Visão geral da operação em tempo real</p>
      </div>

      {/* ── Financial block ─────────────────────────────────────────────── */}
      <div className="card p-6 space-y-5">
        {/* Header + toggle */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
            <DollarSign size={16} className="text-blue-600" />
            {viewMode === 'global' ? 'Resumo Financeiro — Contratos Ativos' : 'Contratos Individuais'}
          </h3>
          <div className="flex items-center bg-gray-100 rounded-lg p-1 gap-1">
            <button
              onClick={() => setViewMode('global')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${viewMode === 'global' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              <DollarSign size={13} /> Global
            </button>
            <button
              onClick={() => setViewMode('individual')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${viewMode === 'individual' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              <FileText size={13} /> Por Contrato
            </button>
          </div>
        </div>

        {/* ── GLOBAL ── */}
        {viewMode === 'global' && (
          <div className="space-y-5">
            {/* Overflow alert */}
            {globalFinancial.overflowCount > 0 && (
              <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                <ShieldAlert size={18} className="text-red-500 flex-shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-red-700">
                    {globalFinancial.overflowCount} contrato{globalFinancial.overflowCount > 1 ? 's' : ''} com executado maior que empenhado
                  </p>
                  <p className="text-xs text-red-500">Mude para "Por Contrato" para identificar e corrigir.</p>
                </div>
              </div>
            )}

            {/* Flow row: Contratado → Empenhado → Executado */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Contratado */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5">
                <p className="text-xs uppercase tracking-wide text-slate-500 font-semibold mb-1">Valor Contratado</p>
                <p className="text-2xl font-bold text-slate-800">{formatCurrency(globalFinancial.totalContrato)}</p>
                <p className="text-xs text-slate-400 mt-1">{globalFinancial.count} contrato{globalFinancial.count !== 1 ? 's' : ''} ativo{globalFinancial.count !== 1 ? 's' : ''}</p>
              </div>

              {/* Empenhado */}
              <div className="relative bg-amber-50 border border-amber-200 rounded-2xl p-5">
                <div className="absolute -left-3 top-1/2 -translate-y-1/2 hidden sm:flex w-6 h-6 bg-white border border-gray-200 rounded-full items-center justify-center shadow-sm">
                  <ArrowRight size={12} className="text-gray-400" />
                </div>
                <p className="text-xs uppercase tracking-wide text-amber-600 font-semibold mb-1">Empenhado</p>
                <p className="text-2xl font-bold text-amber-700">{formatCurrency(globalFinancial.totalEmpenhado)}</p>
                <div className="mt-2 space-y-1">
                  <div className="flex justify-between text-[10px] text-amber-600/70">
                    <span>sobre o contratado</span>
                    <span className="font-semibold">{globalFinancial.pctEmpenhado.toFixed(1)}%</span>
                  </div>
                  <div className="w-full bg-amber-100 rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full ${globalFinancial.pctEmpenhado > 85 ? 'bg-red-500' : 'bg-amber-500'}`}
                      style={{ width: `${globalFinancial.pctEmpenhado}%` }}
                    />
                  </div>
                </div>
                <p className="text-[11px] text-amber-600 mt-2 font-medium">
                  Saldo contrato: <span className={globalFinancial.saldoContrato < 0 ? 'text-red-600' : ''}>{formatCurrency(globalFinancial.saldoContrato)}</span>
                </p>
              </div>

              {/* Executado */}
              <div className="relative bg-blue-50 border border-blue-200 rounded-2xl p-5">
                <div className="absolute -left-3 top-1/2 -translate-y-1/2 hidden sm:flex w-6 h-6 bg-white border border-gray-200 rounded-full items-center justify-center shadow-sm">
                  <ArrowRight size={12} className="text-gray-400" />
                </div>
                <p className="text-xs uppercase tracking-wide text-blue-600 font-semibold mb-1">Executado</p>
                <p className="text-2xl font-bold text-blue-700">{formatCurrency(globalFinancial.totalExecutado)}</p>
                <div className="mt-2 space-y-1">
                  <div className="flex justify-between text-[10px] text-blue-600/70">
                    <span>sobre o empenhado</span>
                    <span className={`font-semibold ${globalFinancial.pctExecutado > 100 ? 'text-red-600' : ''}`}>
                      {globalFinancial.pctExecutado.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full bg-blue-100 rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full ${globalFinancial.pctExecutado > 100 ? 'bg-red-500' : globalFinancial.pctExecutado > 85 ? 'bg-amber-400' : 'bg-blue-500'}`}
                      style={{ width: `${Math.min(100, globalFinancial.pctExecutado)}%` }}
                    />
                  </div>
                </div>
                <p className="text-[11px] text-blue-600 mt-2 font-medium">
                  Saldo execução: <span className={globalFinancial.saldoExecucao < 0 ? 'text-red-600 font-bold' : ''}>{formatCurrency(globalFinancial.saldoExecucao)}</span>
                </p>
              </div>
            </div>

            {/* Summary saldo row */}
            <div className="grid grid-cols-2 gap-3">
              <div className={`rounded-xl px-4 py-3 flex items-center justify-between border ${globalFinancial.saldoContrato < 0 ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-100'}`}>
                <div>
                  <p className="text-xs text-gray-500 font-medium">Saldo do Contrato</p>
                  <p className="text-[11px] text-gray-400">Contratado − Empenhado</p>
                </div>
                <p className={`text-lg font-bold ${globalFinancial.saldoContrato < 0 ? 'text-red-600' : 'text-gray-800'}`}>
                  {formatCurrency(globalFinancial.saldoContrato)}
                </p>
              </div>
              <div className={`rounded-xl px-4 py-3 flex items-center justify-between border ${globalFinancial.saldoExecucao < 0 ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-100'}`}>
                <div>
                  <p className="text-xs text-gray-500 font-medium">Saldo p/ Execução</p>
                  <p className="text-[11px] text-gray-400">Empenhado − Executado</p>
                </div>
                <p className={`text-lg font-bold ${globalFinancial.saldoExecucao < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                  {formatCurrency(globalFinancial.saldoExecucao)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ── INDIVIDUAL ── */}
        {viewMode === 'individual' && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex gap-3 flex-wrap items-end">
              <div className="flex-1 min-w-[150px]">
                <label className="text-xs text-gray-500 mb-1 block">Status</label>
                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="form-select text-sm">
                  <option value="all">Todos os status</option>
                  {Object.entries(CONTRACT_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="flex-1 min-w-[180px]">
                <label className="text-xs text-gray-500 mb-1 block">Cliente</label>
                <select value={filterClient} onChange={(e) => setFilterClient(e.target.value)} className="form-select text-sm">
                  <option value="all">Todos os clientes</option>
                  {clientOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </div>
              {(filterStatus !== 'all' || filterClient !== 'all') && (
                <button onClick={() => { setFilterStatus('all'); setFilterClient('all'); }} className="btn-secondary text-xs h-9 px-3 flex items-center gap-1">
                  <X size={13} /> Limpar
                </button>
              )}
              <span className="text-xs text-gray-400 pb-1 ml-auto">
                {filteredContracts.length} contrato{filteredContracts.length !== 1 ? 's' : ''}
              </span>
            </div>

            {/* Overflow summary if any */}
            {filteredContracts.some((c) => (c.executed_value ?? 0) > (c.committed_value ?? 0)) && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
                <ShieldAlert size={15} className="text-red-500" />
                <p className="text-xs font-semibold text-red-600">Contratos com alerta estão marcados em vermelho</p>
              </div>
            )}

            {filteredContracts.length === 0 ? (
              <div className="py-10 text-center text-gray-400">
                <FileText size={28} className="mx-auto mb-2 opacity-40" />
                <p className="text-sm">Nenhum contrato encontrado.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredContracts.map((c) => <ContractCard key={c.id} contract={c} />)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Counts ──────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Clientes Ativos',  value: counts.clients,       icon: <Users size={20} />,      color: 'text-blue-600 bg-blue-50' },
          { label: 'Veículos',         value: counts.vehicles,      icon: <Car size={20} />,         color: 'text-slate-600 bg-slate-50' },
          { label: 'Embarcações',      value: counts.vessels,       icon: <Anchor size={20} />,      color: 'text-cyan-600 bg-cyan-50' },
          { label: 'Credenciados Ativos', value: counts.credenciados, icon: <TrendingUp size={20} />, color: 'text-amber-600 bg-amber-50' },
        ].map((s, i) => (
          <div key={i} className="card p-4 flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${s.color}`}>{s.icon}</div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{s.value}</p>
              <p className="text-xs text-gray-500">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── OS Status ───────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'OS Abertas',   value: osCounts.aberta,      icon: <Clock size={18} />,        bg: 'bg-blue-50',    border: 'border-blue-100',    text: 'text-blue-600'    },
          { label: 'Em Execução',  value: osCounts.emExecucao,  icon: <ClipboardList size={18} />, bg: 'bg-amber-50',   border: 'border-amber-100',   text: 'text-amber-600'   },
          { label: 'Concluídas',   value: osCounts.finalizada,  icon: <CheckCircle size={18} />,   bg: 'bg-emerald-50', border: 'border-emerald-100', text: 'text-emerald-600' },
          { label: 'Canceladas',   value: osCounts.cancelada,   icon: <AlertTriangle size={18} />, bg: 'bg-red-50',     border: 'border-red-100',     text: 'text-red-600'     },
        ].map((s, i) => (
          <div key={i} className={`card p-4 border ${s.border}`}>
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center mb-2 ${s.bg} ${s.text}`}>{s.icon}</div>
            <p className="text-2xl font-bold text-gray-900">{s.value}</p>
            <p className="text-xs text-gray-500 mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* ── Recent OS ───────────────────────────────────────────────────── */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">Ordens de Serviço Recentes</h3>
          <span className="text-xs text-gray-400">{recentOS.length} mais recentes</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">OS</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Título</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Cliente</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {recentOS.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-gray-400 text-sm">Nenhuma ordem de serviço cadastrada</td>
                </tr>
              ) : recentOS.map((os) => (
                <tr key={os.os_number} className="table-row-hover">
                  <td className="px-5 py-3 font-mono text-xs text-gray-600">{os.os_number}</td>
                  <td className="px-5 py-3 font-medium text-gray-800 max-w-xs truncate">{os.title}</td>
                  <td className="px-5 py-3 text-gray-600 max-w-xs truncate">
                    {(os.clients as unknown as { razao_social: string })?.razao_social ?? '-'}
                  </td>
                  <td className="px-5 py-3">
                    <span className={`badge ${STATUS_COLORS[os.status] ?? 'bg-gray-100 text-gray-600'}`}>
                      {STATUS_LABELS[os.status] ?? os.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right font-medium text-gray-800">
                    {os.approved_value > 0 ? formatCurrency(os.approved_value) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
