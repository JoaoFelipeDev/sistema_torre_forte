import { useEffect, useState, useMemo, useRef } from 'react';
import {
  Anchor, Car, CheckCircle, Clock, ClipboardList, DollarSign, FileText, TrendingUp, Users, X,
} from 'lucide-react';
import gsap from 'gsap';
import { supabase } from '../../lib/supabase';
import { formatCurrency, OS_STATUS_COLORS, OS_STATUS_LABELS, CONTRACT_STATUS_LABELS } from '../../lib/utils';
import { Client, Contract } from '../../types';
import ContractFinancialPanel from '../../components/financial/ContractFinancialPanel';
import FinancialWaterfall from '../../components/financial/FinancialWaterfall';
import { aggregateContractFinancials } from '../../lib/finance';
import { useReducedMotion } from '../../hooks/useReducedMotion';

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
  const [selectedContract, setSelectedContract] = useState<ContractWithClient | null>(null);
  const kpiRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => { loadDashboard(); }, []);

  useEffect(() => {
    if (reduced || loading || !kpiRef.current) return;
    gsap.fromTo(
      kpiRef.current.children,
      { opacity: 0, y: 20 },
      { opacity: 1, y: 0, duration: 0.55, stagger: 0.07, ease: 'power3.out' }
    );
  }, [loading, reduced]);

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

  const activeContracts = useMemo(() => contracts.filter((c) => c.status === 'ativo'), [contracts]);
  const globalFinancial = useMemo(() => aggregateContractFinancials(activeContracts), [activeContracts]);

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
        <div className="w-8 h-8 border-2 border-brass-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">Visão geral da operação em tempo real</p>
      </div>

      <div className="panel p-6 space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h3 className="text-sm font-display font-semibold text-navy-950 flex items-center gap-2 uppercase tracking-wide">
            <DollarSign size={16} className="text-brass-500" />
            {viewMode === 'global' ? 'Resumo Financeiro' : 'Por Contrato'}
          </h3>
          <div className="flex items-center bg-fog-100 rounded-lg p-1 gap-1 border border-steel-600/10">
            <button
              onClick={() => { setViewMode('global'); setSelectedContract(null); }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${viewMode === 'global' ? 'bg-white text-brass-500 shadow-sm' : 'text-steel-600'}`}
            >
              Global
            </button>
            <button
              onClick={() => setViewMode('individual')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${viewMode === 'individual' ? 'bg-white text-brass-500 shadow-sm' : 'text-steel-600'}`}
            >
              Por Contrato
            </button>
          </div>
        </div>

        {viewMode === 'global' && (
          <FinancialWaterfall data={globalFinancial} />
        )}

        {viewMode === 'individual' && (
          <div className="space-y-4">
            <div className="flex gap-3 flex-wrap items-end">
              <div className="flex-1 min-w-[150px]">
                <label className="text-xs text-steel-600 mb-1 block">Status</label>
                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="form-select text-sm">
                  <option value="all">Todos</option>
                  {Object.entries(CONTRACT_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="flex-1 min-w-[180px]">
                <label className="text-xs text-steel-600 mb-1 block">Cliente</label>
                <select value={filterClient} onChange={(e) => setFilterClient(e.target.value)} className="form-select text-sm">
                  <option value="all">Todos</option>
                  {clientOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </div>
              {(filterStatus !== 'all' || filterClient !== 'all') && (
                <button onClick={() => { setFilterStatus('all'); setFilterClient('all'); }} className="btn-secondary text-xs h-9 px-3 flex items-center gap-1">
                  <X size={13} /> Limpar
                </button>
              )}
            </div>

            {selectedContract ? (
              <div className="space-y-3">
                <button onClick={() => setSelectedContract(null)} className="text-xs text-brass-500 hover:underline">
                  ← Voltar à lista
                </button>
                <div className="flex items-center gap-2 mb-2">
                  <span className="font-mono text-sm text-brass-500 font-semibold">{selectedContract.contract_number}</span>
                  <span className="text-sm text-navy-950">{selectedContract.clients?.razao_social}</span>
                </div>
                <ContractFinancialPanel contract={selectedContract} />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredContracts.length === 0 ? (
                  <p className="text-steel-600 text-sm col-span-full py-8 text-center">Nenhum contrato encontrado.</p>
                ) : filteredContracts.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setSelectedContract(c)}
                    className="panel p-4 text-left hover:border-brass-500/40 transition-colors"
                  >
                    <span className="font-mono text-xs text-brass-500 font-semibold">{c.contract_number}</span>
                    <p className="font-medium text-navy-950 mt-1 truncate">{c.clients?.razao_social}</p>
                    <p className="font-mono text-sm text-steel-600 mt-2">
                      Saldo: {formatCurrency(c.available_balance ?? (c.total_value - c.committed_value))}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div ref={kpiRef} className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Clientes Ativos', value: counts.clients, icon: <Users size={20} />, color: 'text-brass-500 bg-brass-500/10' },
          { label: 'Veículos', value: counts.vehicles, icon: <Car size={20} />, color: 'text-steel-600 bg-steel-600/10' },
          { label: 'Embarcações', value: counts.vessels, icon: <Anchor size={20} />, color: 'text-steel-600 bg-steel-600/10' },
          { label: 'Credenciados', value: counts.credenciados, icon: <TrendingUp size={20} />, color: 'text-signal-green-600 bg-signal-green-600/10' },
        ].map((s, i) => (
          <div key={i} className="panel p-4 flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${s.color}`}>{s.icon}</div>
            <div>
              <p className="text-2xl font-mono font-bold text-navy-950">{s.value}</p>
              <p className="text-xs text-steel-600">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'OS Abertas', value: osCounts.aberta, icon: <Clock size={18} />, border: 'border-brass-500/20', text: 'text-brass-500' },
          { label: 'Em Execução', value: osCounts.emExecucao, icon: <ClipboardList size={18} />, border: 'border-steel-600/20', text: 'text-steel-600' },
          { label: 'Concluídas', value: osCounts.finalizada, icon: <CheckCircle size={18} />, border: 'border-signal-green-600/20', text: 'text-signal-green-600' },
          { label: 'Canceladas', value: osCounts.cancelada, icon: <FileText size={18} />, border: 'border-signal-red-600/20', text: 'text-signal-red-600' },
        ].map((s, i) => (
          <div key={i} className={`panel p-4 border ${s.border}`}>
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center mb-2 ${s.text} bg-current/10`}>{s.icon}</div>
            <p className="text-2xl font-mono font-bold text-navy-950">{s.value}</p>
            <p className="text-xs text-steel-600 mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="panel overflow-hidden">
        <div className="px-5 py-4 border-b border-steel-600/10 flex items-center justify-between">
          <h3 className="text-sm font-display font-semibold text-navy-950">Ordens de Serviço Recentes</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-fog-100 border-b border-steel-600/10">
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-600 uppercase">OS</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-600 uppercase">Título</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-600 uppercase">Cliente</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-600 uppercase">Status</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-steel-600 uppercase">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-steel-600/5">
              {recentOS.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-8 text-center text-steel-600 text-sm">Nenhuma ordem cadastrada</td></tr>
              ) : recentOS.map((os) => (
                <tr key={os.os_number} className="table-row-hover">
                  <td className="px-5 py-3 font-mono text-xs text-brass-500">{os.os_number}</td>
                  <td className="px-5 py-3 font-medium text-navy-950 max-w-xs truncate">{os.title}</td>
                  <td className="px-5 py-3 text-steel-600 max-w-xs truncate">
                    {(os.clients as unknown as { razao_social: string })?.razao_social ?? '-'}
                  </td>
                  <td className="px-5 py-3">
                    <span className={`badge ${OS_STATUS_COLORS[os.status] ?? 'bg-steel-600/10 text-steel-600'}`}>
                      {OS_STATUS_LABELS[os.status] ?? os.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-medium text-navy-950">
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
