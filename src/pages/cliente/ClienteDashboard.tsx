import { useEffect, useState } from 'react';
import { Anchor, Car, CheckCircle, ClipboardList, Clock, DollarSign, FileText } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Contract, ServiceOrder, Vehicle, Vessel } from '../../types';
import { OS_STATUS_COLORS, OS_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';

export default function ClienteDashboard() {
  const { profile } = useAuth();
  const [contract, setContract] = useState<Contract | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (profile?.client_id) loadData();
  }, [profile]);

  async function loadData() {
    setLoading(true);
    const clientId = profile!.client_id!;
    const [ct, v, ve, os] = await Promise.all([
      supabase.from('contracts').select('*').eq('client_id', clientId).eq('status', 'ativo').maybeSingle(),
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <div className="flex flex-col items-center gap-3 text-gray-500">
          <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm">Carregando...</span>
        </div>
      </div>
    );
  }

  if (!profile?.client_id) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <div className="text-center">
          <p className="text-gray-500 text-sm">Sua conta não está vinculada a um cliente. Contate o gestor.</p>
        </div>
      </div>
    );
  }

  const committed = contract?.committed_value ?? 0;
  const executed = contract?.executed_value ?? 0;
  const total = contract?.total_value ?? 0;
  const balance = total - committed;
  const usedPct = total > 0 ? Math.min(100, (committed / total) * 100) : 0;

  const osAberta = orders.filter((o) => ['aberta', 'em_analise', 'aguardando_diagnostico', 'aguardando_orcamento', 'aguardando_aprovacao'].includes(o.status)).length;
  const osEmExecucao = orders.filter((o) => ['aprovada', 'em_execucao'].includes(o.status)).length;
  const osFinalizada = orders.filter((o) => ['finalizada', 'faturada', 'paga'].includes(o.status)).length;

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Meu Painel</h1>
        <p className="text-gray-500 text-sm mt-0.5">Visão geral do seu contrato e operação</p>
      </div>

      {/* Contract card */}
      {contract ? (
        <div className="card p-6">
          <div className="flex items-start justify-between mb-5">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <FileText size={16} className="text-blue-600" />
                <span className="font-mono text-sm text-blue-700 font-semibold">{contract.contract_number}</span>
                <span className="badge bg-emerald-50 text-emerald-700">Ativo</span>
              </div>
              <p className="text-xs text-gray-500">
                Vigência: {formatDate(contract.start_date)} até {formatDate(contract.end_date)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
            {[
              { label: 'Valor Contratado', value: total, color: 'text-gray-900' },
              { label: 'Empenhado', value: committed, color: 'text-amber-600' },
              { label: 'Executado', value: executed, color: 'text-blue-600' },
              { label: 'Saldo Disponível', value: balance, color: balance < 0 ? 'text-red-600' : 'text-emerald-600' },
            ].map((s) => (
              <div key={s.label} className="bg-gray-50 rounded-xl p-4">
                <p className="text-xs text-gray-500 mb-1">{s.label}</p>
                <p className={`text-lg font-bold ${s.color}`}>{formatCurrency(s.value)}</p>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-gray-500">
              <span>Consumo do contrato (empenho)</span>
              <span className={usedPct > 85 ? 'text-red-500 font-semibold' : ''}>{usedPct.toFixed(1)}%</span>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-2">
              <div
                className={`h-2 rounded-full transition-all ${usedPct > 85 ? 'bg-red-500' : usedPct > 70 ? 'bg-amber-500' : 'bg-blue-600'}`}
                style={{ width: `${usedPct}%` }}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="card p-6 text-center text-gray-400">Nenhum contrato ativo encontrado.</div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Veículos', value: vehicles.length, icon: <Car size={18} />, color: 'text-blue-600 bg-blue-50' },
          { label: 'Embarcações', value: vessels.length, icon: <Anchor size={18} />, color: 'text-cyan-600 bg-cyan-50' },
          { label: 'OS em Aberto', value: osAberta, icon: <Clock size={18} />, color: 'text-amber-600 bg-amber-50' },
          { label: 'Em Execução', value: osEmExecucao, icon: <ClipboardList size={18} />, color: 'text-orange-600 bg-orange-50' },
          { label: 'Concluídas', value: osFinalizada, icon: <CheckCircle size={18} />, color: 'text-emerald-600 bg-emerald-50' },
        ].map((s, i) => (
          <div key={i} className="card p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${s.color}`}>{s.icon}</div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{s.value}</p>
              <p className="text-xs text-gray-500">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Fleet */}
      {(vehicles.length > 0 || vessels.length > 0) && (
        <div className="grid lg:grid-cols-2 gap-5">
          {vehicles.length > 0 && (
            <div className="card overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Car size={16} className="text-blue-600" />
                  <h3 className="text-sm font-semibold text-gray-700">Frota de Veículos</h3>
                </div>
                <span className="text-xs text-gray-400">{vehicles.length} total</span>
              </div>
              <div className="divide-y divide-gray-50">
                {vehicles.slice(0, 6).map((v) => (
                  <div key={v.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <p className="font-mono font-semibold text-gray-900 text-sm">{v.plate}</p>
                      <p className="text-xs text-gray-500">{v.brand} {v.model} · {v.year}</p>
                    </div>
                    <span className={`badge ${v.status === 'ativo' ? 'bg-emerald-50 text-emerald-700' : v.status === 'em_manutencao' ? 'bg-orange-50 text-orange-700' : 'bg-gray-100 text-gray-600'}`}>
                      {v.status === 'ativo' ? 'Ativo' : v.status === 'em_manutencao' ? 'Em Manutenção' : v.status}
                    </span>
                  </div>
                ))}
                {vehicles.length > 6 && (
                  <p className="px-5 py-2 text-xs text-gray-400 text-center">+{vehicles.length - 6} veículos</p>
                )}
              </div>
            </div>
          )}
          {vessels.length > 0 && (
            <div className="card overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Anchor size={16} className="text-cyan-600" />
                  <h3 className="text-sm font-semibold text-gray-700">Embarcações</h3>
                </div>
                <span className="text-xs text-gray-400">{vessels.length} total</span>
              </div>
              <div className="divide-y divide-gray-50">
                {vessels.slice(0, 6).map((v) => (
                  <div key={v.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-gray-900 text-sm">{v.name}</p>
                      <p className="text-xs text-gray-500">{v.vessel_type} · {v.hour_meter}h</p>
                    </div>
                    <span className={`badge ${v.status === 'ativo' ? 'bg-emerald-50 text-emerald-700' : v.status === 'em_manutencao' ? 'bg-orange-50 text-orange-700' : 'bg-gray-100 text-gray-600'}`}>
                      {v.status === 'ativo' ? 'Ativo' : v.status === 'em_manutencao' ? 'Em Manutenção' : v.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Financeiro do contrato */}
      {contract && (
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-4">
            <DollarSign size={16} className="text-emerald-600" />
            <h3 className="text-sm font-semibold text-gray-700">Composição Financeira do Contrato</h3>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Faturado', value: contract.invoiced_value, color: 'text-blue-700' },
              { label: 'Pago', value: contract.paid_value, color: 'text-emerald-700' },
              { label: 'A Pagar', value: contract.invoiced_value - contract.paid_value, color: 'text-amber-700' },
              { label: 'Saldo Contrato', value: balance, color: balance < 0 ? 'text-red-700' : 'text-emerald-700' },
            ].map((s) => (
              <div key={s.label} className="bg-gray-50 rounded-xl p-4">
                <p className="text-xs text-gray-500 mb-1">{s.label}</p>
                <p className={`text-base font-bold ${s.color}`}>{formatCurrency(s.value)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent OS */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">Ordens de Serviço</h3>
          <span className="text-xs text-gray-400">{orders.length} total</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">OS</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Serviço</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Abertura</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {orders.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-400">Nenhuma ordem de serviço encontrada.</td></tr>
              ) : (
                orders.slice(0, 10).map((o) => (
                  <tr key={o.id} className="table-row-hover">
                    <td className="px-5 py-3 font-mono text-xs text-blue-700 font-semibold">{o.os_number}</td>
                    <td className="px-5 py-3 font-medium text-gray-900 max-w-xs truncate">{o.title}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${OS_STATUS_COLORS[o.status]}`}>{OS_STATUS_LABELS[o.status]}</span>
                    </td>
                    <td className="px-5 py-3 text-gray-600 text-xs">{formatDate(o.opened_at)}</td>
                    <td className="px-5 py-3 text-right font-medium text-gray-800">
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
