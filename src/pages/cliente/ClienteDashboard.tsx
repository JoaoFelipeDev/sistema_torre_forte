import { useEffect, useState, useRef } from 'react';
import { Anchor, Car, CheckCircle, ClipboardList, Clock, FileText, Plus } from 'lucide-react';
import gsap from 'gsap';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { requestOpenChamado, useNavigation } from '../../contexts/NavigationContext';
import { Contract, ServiceOrder, Vehicle, Vessel } from '../../types';
import { OS_STATUS_COLORS, OS_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';
import ContractFinancialPanel from '../../components/financial/ContractFinancialPanel';
import { useReducedMotion } from '../../hooks/useReducedMotion';

export default function ClienteDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigation();
  const [contract, setContract] = useState<Contract | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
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
    const [ct, v, ve, os] = await Promise.all([
      supabase.from('contracts').select('*').eq('client_id', clientId).eq('status', 'ativo').order('total_value', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('vehicles').select('*').eq('client_id', clientId).order('created_at', { ascending: false }),
      supabase.from('vessels').select('*').eq('client_id', clientId).order('created_at', { ascending: false }),
      supabase.from('service_orders').select('*, credenciados(razao_social)').eq('client_id', clientId).order('created_at', { ascending: false }),
    ]);
    setContract(ct.data as Contract | null);
    setVehicles(v.data ?? []);
    setVessels(ve.data ?? []);
    setOrders((os.data ?? []) as ServiceOrder[]);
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
  const osEmExecucao = orders.filter((o) => ['aprovada', 'em_execucao'].includes(o.status)).length;
  const osFinalizada = orders.filter((o) => ['finalizada', 'faturada', 'paga'].includes(o.status)).length;

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="page-title">Meu Painel</h1>
          <p className="page-subtitle">Visão geral do seu contrato e operação</p>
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

      <div ref={kpiRef} className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Veículos', value: vehicles.length, icon: <Car size={18} />, color: 'text-brass-500 bg-brass-500/10' },
          { label: 'Embarcações', value: vessels.length, icon: <Anchor size={18} />, color: 'text-steel-600 bg-steel-600/10' },
          { label: 'OS em Aberto', value: osAberta, icon: <Clock size={18} />, color: 'text-brass-500 bg-brass-500/10' },
          { label: 'Em Execução', value: osEmExecucao, icon: <ClipboardList size={18} />, color: 'text-steel-600 bg-steel-600/10' },
          { label: 'Concluídas', value: osFinalizada, icon: <CheckCircle size={18} />, color: 'text-signal-green-600 bg-signal-green-600/10' },
        ].map((s, i) => (
          <div key={i} className="panel p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${s.color}`}>{s.icon}</div>
            <div>
              <p className="text-2xl font-mono font-bold text-navy-950">{s.value}</p>
              <p className="text-xs text-steel-600">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {(vehicles.length > 0 || vessels.length > 0) && (
        <div className="grid lg:grid-cols-2 gap-5">
          {vehicles.length > 0 && (
            <div className="panel overflow-hidden">
              <div className="px-5 py-4 border-b border-steel-600/10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Car size={16} className="text-brass-500" />
                  <h3 className="text-sm font-display font-semibold text-navy-950">Frota de Veículos</h3>
                </div>
                <span className="text-xs text-steel-600">{vehicles.length} total</span>
              </div>
              <div className="divide-y divide-steel-600/5">
                {vehicles.slice(0, 6).map((v) => (
                  <div key={v.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <p className="font-mono font-semibold text-navy-950 text-sm">{v.plate}</p>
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
                  <h3 className="text-sm font-display font-semibold text-navy-950">Embarcações</h3>
                </div>
              </div>
              <div className="divide-y divide-steel-600/5">
                {vessels.slice(0, 6).map((v) => (
                  <div key={v.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-navy-950 text-sm">{v.name}</p>
                      <p className="text-xs text-steel-600">{v.vessel_type} · {v.hour_meter}h</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="panel overflow-hidden">
        <div className="px-5 py-4 border-b border-steel-600/10 flex items-center justify-between">
          <h3 className="text-sm font-display font-semibold text-navy-950">Ordens de Serviço</h3>
          <span className="text-xs text-steel-600">{orders.length} total</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-fog-100 border-b border-steel-600/10">
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-600 uppercase">OS</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-600 uppercase">Serviço</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-600 uppercase">Status</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-600 uppercase">Abertura</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-steel-600 uppercase">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-steel-600/5">
              {orders.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-steel-600">Nenhuma ordem de serviço. Abra a primeira solicitação.</td></tr>
              ) : (
                orders.slice(0, 10).map((o) => (
                  <tr key={o.id} className="table-row-hover">
                    <td className="px-5 py-3 font-mono text-xs text-brass-500 font-semibold">{o.os_number}</td>
                    <td className="px-5 py-3 font-medium text-navy-950 max-w-xs truncate">{o.title}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${OS_STATUS_COLORS[o.status]}`}>{OS_STATUS_LABELS[o.status]}</span>
                    </td>
                    <td className="px-5 py-3 text-steel-600 text-xs">{formatDate(o.opened_at)}</td>
                    <td className="px-5 py-3 text-right font-mono font-medium text-navy-950">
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
