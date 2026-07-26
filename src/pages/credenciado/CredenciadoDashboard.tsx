import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, ClipboardList, Clock, DollarSign, RefreshCw } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Budget, ServiceOrder } from '../../types';
import { BUDGET_STATUS_COLORS, BUDGET_STATUS_LABELS, OS_STATUS_COLORS, OS_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';

export default function CredenciadoDashboard() {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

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

  async function loadData() {
    const credenciadoId = profile?.credenciado_id;
    if (!credenciadoId) return;
    const [os, b] = await Promise.all([
      supabase
        .from('service_orders')
        .select('*, clients(razao_social), vehicles(plate, brand, model), vessels(name)')
        .eq('credenciado_id', credenciadoId)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('budgets')
        .select('*, service_orders(os_number, title)')
        .eq('credenciado_id', credenciadoId)
        .order('created_at', { ascending: false }),
    ]);
    setOrders((os.data ?? []) as ServiceOrder[]);
    setBudgets((b.data ?? []) as Budget[]);
    setLastUpdated(new Date());
    setLoading(false);
  }

  if (!profile?.credenciado_id) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <div className="text-center max-w-md space-y-2">
          <p className="text-gray-500 text-sm">Sua conta não está vinculada a um credenciado.</p>
          <p className="text-gray-400 text-xs">Peça ao gestor para vincular seu perfil a um credenciado no sistema.</p>
        </div>
      </div>
    );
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

  const aguardandoOrcamento = orders.filter((o) => o.status === 'aguardando_orcamento');
  const aprovadas = orders.filter((o) => ['aprovada', 'em_execucao'].includes(o.status));
  const finalizadas = orders.filter((o) => ['finalizada', 'faturada', 'paga'].includes(o.status));
  const budgetsAprovados = budgets.filter((b) => b.status === 'aprovado');
  const totalAprovado = budgetsAprovados.reduce((s, b) => s + (b.total_value ?? 0), 0);
  const pendentes = budgets.filter((b) => b.status === 'pendente');

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Meu Painel</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            Atualizado às {lastUpdated.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
        <button onClick={loadData} className="btn-secondary gap-1.5 text-sm">
          <RefreshCw size={15} /> Atualizar
        </button>
      </div>

      {/* Alerts */}
      {aguardandoOrcamento.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-4 flex items-start gap-3">
          <AlertCircle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-amber-800">
              {aguardandoOrcamento.length} OS aguardando seu orçamento
            </p>
            <p className="text-xs text-amber-700 mt-0.5">
              Acesse "Solicitações" para enviar os orçamentos pendentes.
            </p>
          </div>
        </div>
      )}

      {aprovadas.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-5 py-4 flex items-start gap-3">
          <CheckCircle size={18} className="text-blue-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-blue-800">
              {aprovadas.length} OS aprovada{aprovadas.length > 1 ? 's' : ''} — execute o serviço
            </p>
            <p className="text-xs text-blue-700 mt-0.5">
              Acesse "Solicitações" para iniciar ou finalizar a execução.
            </p>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Solicitações Totais', value: orders.length, icon: <ClipboardList size={18} />, color: 'text-blue-600 bg-blue-50' },
          { label: 'Aguard. Orçamento', value: aguardandoOrcamento.length, icon: <Clock size={18} />, color: 'text-amber-600 bg-amber-50' },
          { label: 'Concluídas', value: finalizadas.length, icon: <CheckCircle size={18} />, color: 'text-emerald-600 bg-emerald-50' },
          { label: 'Total Aprovado', value: formatCurrency(totalAprovado), icon: <DollarSign size={18} />, color: 'text-green-600 bg-green-50', isText: true as const },
        ].map((s, i) => (
          <div key={i} className="card p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${s.color}`}>{s.icon}</div>
            <div>
              <p className={`font-bold text-gray-900 ${s.isText ? 'text-base' : 'text-2xl'}`}>{s.value}</p>
              <p className="text-xs text-gray-500">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Orçamentos pendentes */}
      {pendentes.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-4 flex items-center gap-3">
          <Clock size={18} className="text-amber-600 flex-shrink-0" />
          <p className="text-sm text-amber-800">
            <span className="font-bold">{pendentes.length} orçamento{pendentes.length > 1 ? 's' : ''}</span> aguardando aprovação do gestor.
          </p>
        </div>
      )}

      {/* Recent OS table */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">Solicitações Recentes</h3>
          <span className="text-xs text-gray-400">{orders.length} total</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">OS</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Serviço</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Data</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {orders.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-400">Nenhuma solicitação ainda.</td></tr>
              ) : (
                orders.slice(0, 8).map((o) => (
                  <tr key={o.id} className="table-row-hover">
                    <td className="px-5 py-3 font-mono text-xs text-blue-700 font-semibold">{o.os_number}</td>
                    <td className="px-5 py-3 font-medium text-gray-900 max-w-xs truncate">{o.title}</td>
                    <td className="px-5 py-3"><span className={`badge ${OS_STATUS_COLORS[o.status]}`}>{OS_STATUS_LABELS[o.status]}</span></td>
                    <td className="px-5 py-3 text-gray-500 text-xs">{formatDate(o.opened_at)}</td>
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

      {/* Budgets summary */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">Orçamentos Recentes</h3>
          <span className="text-xs text-gray-400">{budgets.length} total</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">OS</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Enviado em</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {budgets.length === 0 ? (
                <tr><td colSpan={4} className="px-5 py-10 text-center text-gray-400">Nenhum orçamento enviado ainda.</td></tr>
              ) : (
                budgets.slice(0, 8).map((b) => (
                  <tr key={b.id} className="table-row-hover">
                    <td className="px-5 py-3 font-mono text-xs text-blue-700 font-semibold">{b.service_orders?.os_number ?? '-'}</td>
                    <td className="px-5 py-3"><span className={`badge ${BUDGET_STATUS_COLORS[b.status]}`}>{BUDGET_STATUS_LABELS[b.status]}</span></td>
                    <td className="px-5 py-3 text-gray-500 text-xs">{formatDate(b.submitted_at ?? b.created_at)}</td>
                    <td className="px-5 py-3 text-right font-bold text-gray-900">{formatCurrency(b.total_value ?? 0)}</td>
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
