import { useEffect, useState } from 'react';
import { BarChart3, CheckCircle, Clock, DollarSign, TrendingUp, XCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Budget } from '../../types';
import { BUDGET_STATUS_COLORS, BUDGET_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';

type BudgetWithOS = Budget & {
  service_orders?: { os_number: string; title: string; approved_value: number; status: string };
};

export default function CredenciadoFinancial() {
  const { profile } = useAuth();
  const [budgets, setBudgets] = useState<BudgetWithOS[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile) return;
    if (!profile.credenciado_id) {
      setLoading(false);
      return;
    }
    loadData();
  }, [profile]);

  async function loadData() {
    setLoading(true);
    const { data } = await supabase
      .from('budgets')
      .select('*, service_orders(os_number, title, approved_value, status)')
      .eq('credenciado_id', profile!.credenciado_id!)
      .order('created_at', { ascending: false });
    setBudgets((data ?? []) as BudgetWithOS[]);
    setLoading(false);
  }

  if (!profile?.credenciado_id) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <p className="text-steel-400 text-sm">Conta não vinculada a um credenciado. Contate o gestor.</p>
      </div>
    );
  }

  const aprovados = budgets.filter((b) => b.status === 'aprovado');
  const pendentes = budgets.filter((b) => b.status === 'pendente');
  const reprovados = budgets.filter((b) => b.status === 'reprovado');
  const totalAprovado = aprovados.reduce((s, b) => s + (b.total_value ?? 0), 0);
  const totalPendente = pendentes.reduce((s, b) => s + (b.total_value ?? 0), 0);
  const totalPecas = aprovados.reduce((s, b) => s + (b.total_parts ?? 0), 0);
  const totalServicos = aprovados.reduce((s, b) => s + (b.total_services ?? 0), 0);
  const totalMaoDeObra = aprovados.reduce((s, b) => s + (b.total_labor ?? 0), 0);

  const monthlyApproved: Record<string, number> = {};
  aprovados.forEach((b) => {
    const month = (b.submitted_at ?? b.created_at).slice(0, 7);
    monthlyApproved[month] = (monthlyApproved[month] ?? 0) + (b.total_value ?? 0);
  });
  const months = Object.entries(monthlyApproved).sort(([a], [b]) => a.localeCompare(b)).slice(-6);
  const maxMonthValue = Math.max(...months.map(([, v]) => v), 1);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center">
          <DollarSign size={20} className="text-emerald-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Financeiro</h1>
          <p className="text-steel-400 text-sm mt-0.5">Resumo financeiro dos seus orçamentos</p>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Aprovado', value: formatCurrency(totalAprovado), color: 'text-emerald-400', bg: 'bg-emerald-500/15', icon: <CheckCircle size={18} className="text-emerald-400" /> },
          { label: 'Aguardando Aprovação', value: formatCurrency(totalPendente), color: 'text-amber-300', bg: 'bg-amber-500/10', icon: <Clock size={18} className="text-amber-400" /> },
          { label: 'Orçamentos Aprovados', value: aprovados.length.toString(), color: 'text-cyan-300', bg: 'bg-chart-5/10', icon: <TrendingUp size={18} className="text-brass-500" /> },
          { label: 'Reprovados', value: reprovados.length.toString(), color: 'text-red-400', bg: 'bg-signal-red-600/10', icon: <XCircle size={18} className="text-red-500" /> },
        ].map((s, i) => (
          <div key={i} className="card p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${s.bg}`}>{s.icon}</div>
            <div>
              <p className={`font-bold text-lg ${s.color}`}>{s.value}</p>
              <p className="text-xs text-steel-400">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Breakdown + Monthly chart */}
      <div className="grid lg:grid-cols-2 gap-5">
        {/* Breakdown */}
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-5">
            <BarChart3 size={16} className="text-brass-500" />
            <h3 className="text-sm font-semibold text-fog-200">Composição dos Aprovados</h3>
          </div>
          {aprovados.length === 0 ? (
            <p className="text-steel-500 text-sm text-center py-6">Nenhum orçamento aprovado ainda.</p>
          ) : (
            <div className="space-y-3">
              {[
                { label: 'Peças', value: totalPecas, color: 'bg-cyan-500' },
                { label: 'Serviços', value: totalServicos, color: 'bg-amber-500' },
                { label: 'Mão de Obra', value: totalMaoDeObra, color: 'bg-emerald-500' },
              ].map((row) => {
                const pct = totalAprovado > 0 ? (row.value / totalAprovado) * 100 : 0;
                return (
                  <div key={row.label}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-steel-400">{row.label}</span>
                      <span className="font-medium text-fog-200">{formatCurrency(row.value)} <span className="text-steel-500 text-xs">({pct.toFixed(0)}%)</span></span>
                    </div>
                    <div className="w-full bg-navy-800 rounded-full h-2">
                      <div className={`h-2 rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
              <div className="pt-3 border-t border-steel-600/20 flex justify-between font-semibold text-sm">
                <span>Total Aprovado</span>
                <span className="text-emerald-400">{formatCurrency(totalAprovado)}</span>
              </div>
            </div>
          )}
        </div>

        {/* Monthly bar chart */}
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-5">
            <TrendingUp size={16} className="text-emerald-400" />
            <h3 className="text-sm font-semibold text-fog-200">Aprovados por Mês (últimos 6)</h3>
          </div>
          {months.length === 0 ? (
            <p className="text-steel-500 text-sm text-center py-6">Sem dados mensais ainda.</p>
          ) : (
            <div className="flex items-end gap-2 h-36">
              {months.map(([month, value]) => {
                const heightPct = (value / maxMonthValue) * 100;
                const [y, m] = month.split('-');
                const monthName = new Date(parseInt(y), parseInt(m) - 1).toLocaleString('pt-BR', { month: 'short' });
                return (
                  <div key={month} className="flex-1 flex flex-col items-center gap-1">
                    <span className="text-xs text-steel-400">{formatCurrency(value).replace('R$\u00a0', '')}</span>
                    <div className="w-full bg-emerald-100 rounded-t-lg relative overflow-hidden" style={{ height: '80px' }}>
                      <div
                        className="absolute bottom-0 left-0 right-0 bg-emerald-500 rounded-t-lg transition-all"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-xs text-steel-400 capitalize">{monthName}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Budget list */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-steel-600/20 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-fog-200">Histórico de Orçamentos</h3>
          <span className="text-xs text-steel-500">{budgets.length} total</span>
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-7 h-7 border-2 border-brass-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-divider">
              <thead>
                <tr className="bg-navy-800/50 border-b border-steel-600/20">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">OS</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Serviço</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Data</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Peças</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Serviços</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">M.O.</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Total</th>
                </tr>
              </thead>
              <tbody>
                {budgets.length === 0 ? (
                  <tr><td colSpan={8} className="px-5 py-10 text-center text-steel-500">Nenhum orçamento enviado ainda.</td></tr>
                ) : (
                  budgets.map((b) => (
                    <tr key={b.id} className="table-row-hover">
                      <td className="px-5 py-3 font-mono text-xs text-cyan-300 font-semibold">{b.service_orders?.os_number ?? '-'}</td>
                      <td className="px-5 py-3 text-fog-200 max-w-xs truncate">{b.service_orders?.title ?? '-'}</td>
                      <td className="px-5 py-3">
                        <span className={`badge ${BUDGET_STATUS_COLORS[b.status]}`}>{BUDGET_STATUS_LABELS[b.status]}</span>
                      </td>
                      <td className="px-5 py-3 text-steel-400 text-xs">{formatDate(b.submitted_at ?? b.created_at)}</td>
                      <td className="px-5 py-3 text-right text-steel-400">{formatCurrency(b.total_parts ?? 0)}</td>
                      <td className="px-5 py-3 text-right text-steel-400">{formatCurrency(b.total_services ?? 0)}</td>
                      <td className="px-5 py-3 text-right text-steel-400">{formatCurrency(b.total_labor ?? 0)}</td>
                      <td className="px-5 py-3 text-right font-bold text-fog-100">{formatCurrency(b.total_value ?? 0)}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {budgets.length > 0 && (
                <tfoot>
                  <tr className="bg-navy-800/50 border-t border-steel-600/25">
                    <td colSpan={4} className="px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Total Aprovado</td>
                    <td className="px-5 py-3 text-right font-semibold text-fog-200">{formatCurrency(totalPecas)}</td>
                    <td className="px-5 py-3 text-right font-semibold text-fog-200">{formatCurrency(totalServicos)}</td>
                    <td className="px-5 py-3 text-right font-semibold text-fog-200">{formatCurrency(totalMaoDeObra)}</td>
                    <td className="px-5 py-3 text-right font-bold text-emerald-400 text-base">{formatCurrency(totalAprovado)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
