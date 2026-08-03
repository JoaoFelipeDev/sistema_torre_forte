import { useEffect, useMemo, useState } from 'react';
import { CheckCircle, Clock, DollarSign, FileText, TrendingUp, Wrench } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { ServiceOrder } from '../../types';
import { OS_STATUS_COLORS, OS_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';

type OsFinancial = ServiceOrder & {
  clients?: { razao_social: string };
};

export default function CredenciadoFinancial() {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<OsFinancial[]>([]);
  const [nfOsIds, setNfOsIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile) return;
    if (!profile.credenciado_id) {
      setLoading(false);
      return;
    }
    void loadData();
  }, [profile]);

  async function loadData() {
    setLoading(true);
    const credId = profile!.credenciado_id!;
    const { data } = await supabase
      .from('service_orders')
      .select('*, clients(razao_social)')
      .eq('credenciado_id', credId)
      .in('status', ['em_execucao', 'finalizada', 'faturada', 'paga'])
      .order('updated_at', { ascending: false });

    const list = (data ?? []) as OsFinancial[];
    setOrders(list);

    const ids = list.map((o) => o.id);
    if (ids.length > 0) {
      const { data: atts } = await supabase
        .from('service_order_attachments')
        .select('service_order_id')
        .eq('category', 'nota_fiscal')
        .in('service_order_id', ids);
      setNfOsIds(new Set((atts ?? []).map((a) => a.service_order_id)));
    } else {
      setNfOsIds(new Set());
    }
    setLoading(false);
  }

  const stats = useMemo(() => {
    const aReceber = orders.filter((o) => o.status === 'faturada');
    const pagos = orders.filter((o) => o.status === 'paga');
    const aFaturar = orders.filter((o) =>
      o.status === 'em_execucao' || (o.status === 'finalizada' && !o.invoice_submitted_at)
    );
    const totalAReceber = aReceber.reduce((s, o) => s + (o.approved_value ?? 0), 0);
    const totalPago = pagos.reduce((s, o) => s + (o.approved_value ?? 0), 0);
    const totalFaturado = totalAReceber + totalPago;
    return {
      aReceber,
      pagos,
      aFaturar,
      totalAReceber,
      totalPago,
      totalFaturado,
      aFaturarCount: aFaturar.length,
    };
  }, [orders]);

  const tableRows = useMemo(
    () => orders.filter((o) => ['faturada', 'paga', 'em_execucao', 'finalizada'].includes(o.status)),
    [orders],
  );

  function financialLabel(os: OsFinancial): { label: string; className: string } {
    if (os.status === 'paga') return { label: 'Pago', className: 'bg-signal-green-600/10 text-signal-green-600' };
    if (os.status === 'faturada') return { label: 'A receber', className: 'bg-amber-500/15 text-amber-300' };
    if (os.status === 'em_execucao' || os.status === 'finalizada') {
      return { label: 'A faturar', className: 'bg-steel-600/15 text-steel-400' };
    }
    return { label: OS_STATUS_LABELS[os.status] ?? os.status, className: OS_STATUS_COLORS[os.status] ?? '' };
  }

  if (!profile?.credenciado_id) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <p className="text-steel-400 text-sm">Conta não vinculada a um credenciado. Contate o gestor.</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-emerald-500/15 rounded-xl flex items-center justify-center">
          <DollarSign size={20} className="text-emerald-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Financeiro</h1>
          <p className="text-steel-400 text-sm mt-0.5">
            Valores das OS concluídas com nota fiscal
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'A receber',
            value: formatCurrency(stats.totalAReceber),
            color: 'text-amber-300',
            bg: 'bg-amber-500/10',
            icon: <Clock size={18} className="text-amber-400" />,
          },
          {
            label: 'Pago',
            value: formatCurrency(stats.totalPago),
            color: 'text-emerald-400',
            bg: 'bg-emerald-500/15',
            icon: <CheckCircle size={18} className="text-emerald-400" />,
          },
          {
            label: 'Total faturado',
            value: formatCurrency(stats.totalFaturado),
            color: 'text-cyan-300',
            bg: 'bg-chart-5/10',
            icon: <TrendingUp size={18} className="text-brass-500" />,
          },
          {
            label: 'A faturar (OS)',
            value: String(stats.aFaturarCount),
            color: 'text-fog-100',
            bg: 'bg-navy-800',
            icon: <Wrench size={18} className="text-steel-400" />,
          },
        ].map((s) => (
          <div key={s.label} className="card p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${s.bg}`}>{s.icon}</div>
            <div>
              <p className={`font-bold text-lg ${s.color}`}>{s.value}</p>
              <p className="text-xs text-steel-400">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-steel-600/20 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-fog-200">Ordens de serviço</h3>
          <span className="text-xs text-steel-500">{tableRows.length} total</span>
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
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Cliente</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Serviço</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Status OS</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Financeiro</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">NF</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Previsão pgto</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Valor</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-steel-500">
                      Nenhuma OS em execução ou faturada ainda. Finalize o serviço e envie a NF em Solicitações.
                    </td>
                  </tr>
                ) : (
                  tableRows.map((o) => {
                    const fin = financialLabel(o);
                    const due = o.payment_due_date;
                    const overdue = Boolean(
                      due && o.status === 'faturada' && new Date(due + 'T12:00:00') < new Date(new Date().toDateString())
                    );
                    return (
                      <tr key={o.id} className="table-row-hover">
                        <td className="px-5 py-3 font-mono text-xs text-cyan-300 font-semibold">{o.os_number}</td>
                        <td className="px-5 py-3 text-fog-200">{o.clients?.razao_social ?? '—'}</td>
                        <td className="px-5 py-3 text-fog-200 max-w-xs truncate">{o.title}</td>
                        <td className="px-5 py-3">
                          <span className={`badge ${OS_STATUS_COLORS[o.status] ?? 'bg-navy-800 text-steel-400'}`}>
                            {OS_STATUS_LABELS[o.status]}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          <span className={`badge ${fin.className}`}>{fin.label}</span>
                        </td>
                        <td className="px-5 py-3 text-xs text-steel-400">
                          {o.invoice_number || (nfOsIds.has(o.id) ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400">
                              <FileText size={12} /> Anexada
                            </span>
                          ) : '—')}
                          {o.invoice_submitted_at && (
                            <span className="block text-[10px] text-steel-500 mt-0.5">
                              {formatDate(o.invoice_submitted_at)}
                            </span>
                          )}
                        </td>
                        <td className={`px-5 py-3 text-xs font-mono ${overdue ? 'text-signal-red-600 font-semibold' : 'text-steel-400'}`}>
                          {due ? (
                            <>
                              {formatDate(due)}
                              {overdue && <span className="block text-[10px]">Em atraso</span>}
                              {o.status === 'paga' && <span className="block text-[10px] text-signal-green-600">Quitada</span>}
                            </>
                          ) : '—'}
                        </td>
                        <td className="px-5 py-3 text-right font-bold text-fog-100">
                          {o.approved_value > 0 ? formatCurrency(o.approved_value) : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
