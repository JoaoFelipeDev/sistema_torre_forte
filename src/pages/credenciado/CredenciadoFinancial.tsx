import { useEffect, useMemo, useState } from 'react';
import { CheckCircle, Clock, DollarSign, Download, FileText, TrendingUp, Wrench } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Credenciado, ServiceOrder } from '../../types';
import { OS_STATUS_COLORS, OS_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn, ExportSummaryItem } from '../../lib/export';
import {
  cadastroForMonths,
  computePaymentDueDate,
  DEFAULT_TAX_WITHHOLDING_PERCENT,
  monthKeyFromDate,
  osLineFinance,
  statementForOrders,
} from '../../lib/credenciado-finance';
import HorizontalScrollArea from '../../components/ui/HorizontalScrollArea';

type OsFinancial = ServiceOrder & {
  clients?: { razao_social: string };
};

function currentYearMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function CredenciadoFinancial() {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<OsFinancial[]>([]);
  const [cred, setCred] = useState<Credenciado | null>(null);
  const [nfOsIds, setNfOsIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  const [period, setPeriod] = useState<string>('all');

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
    const [{ data: osData }, { data: credData }] = await Promise.all([
      supabase
        .from('service_orders')
        .select('*, clients(razao_social)')
        .eq('credenciado_id', credId)
        .in('status', ['em_execucao', 'finalizada', 'faturada', 'aguardando_validacao_pagamento', 'paga'])
        .order('updated_at', { ascending: false }),
      supabase.from('credenciados').select('*').eq('id', credId).maybeSingle(),
    ]);

    const list = (osData ?? []) as OsFinancial[];
    setOrders(list);
    setCred((credData as Credenciado | null) ?? null);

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

  const feePct = cred?.torre_fee_percent ?? 0;
  const cadastroFee = cred?.cadastro_fee ?? 0;
  const paymentDays = cred?.payment_days_after_close ?? 45;
  const simplesNacional = cred?.simples_nacional === true;
  const withholdingPct = simplesNacional ? 0 : (cred?.tax_withholding_percent ?? DEFAULT_TAX_WITHHOLDING_PERCENT);

  const periodOptions = useMemo(() => {
    const months = new Set<string>([currentYearMonth()]);
    for (const o of orders) {
      const key = monthKeyFromDate(o.invoiced_at ?? o.invoice_submitted_at ?? o.created_at);
      if (key) months.add(key);
    }
    return Array.from(months).sort().reverse();
  }, [orders]);

  const periodOrders = useMemo(() => {
    if (period === 'all') return orders;
    return orders.filter((o) => {
      const key = monthKeyFromDate(o.invoiced_at ?? o.invoice_submitted_at ?? o.created_at);
      return key === period;
    });
  }, [orders, period]);

  const stats = useMemo(() => {
    const aReceber = periodOrders.filter((o) =>
      o.status === 'faturada' || o.status === 'aguardando_validacao_pagamento'
    );
    const pagos = periodOrders.filter((o) => o.status === 'paga');
    const aFaturar = periodOrders.filter((o) =>
      o.status === 'em_execucao'
      || o.status === 'aguardando_confirmacao_cliente'
      || (o.status === 'finalizada' && !o.invoice_submitted_at)
    );
    const billed = [...aReceber, ...pagos];
    const financeCred = {
      torre_fee_percent: feePct,
      cadastro_fee: cadastroFee,
      tax_withholding_percent: withholdingPct,
      simples_nacional: simplesNacional,
    };
    const statement = statementForOrders(billed, financeCred);
    const aReceberStmt = statementForOrders(aReceber, { ...financeCred, cadastro_fee: 0 });
    const pagosStmt = statementForOrders(pagos, { ...financeCred, cadastro_fee: 0 });
    return {
      aReceber,
      pagos,
      aFaturar,
      aReceberNet: aReceberStmt.net,
      pagosNet: pagosStmt.net,
      statement,
      aFaturarCount: aFaturar.length,
    };
  }, [periodOrders, feePct, cadastroFee, withholdingPct, simplesNacional]);

  const tableRows = useMemo(
    () => periodOrders.filter((o) => ['faturada', 'paga', 'em_execucao', 'finalizada'].includes(o.status)),
    [periodOrders],
  );

  const cadastroMonths = useMemo(
    () => cadastroForMonths(periodOrders, cadastroFee),
    [periodOrders, cadastroFee],
  );

  function dueDateFor(os: OsFinancial): string | null {
    if (os.payment_due_date) return os.payment_due_date;
    const from = os.invoiced_at ?? os.invoice_submitted_at;
    const computed = computePaymentDueDate(from, paymentDays);
    return computed ? computed.toISOString().slice(0, 10) : null;
  }

  function financialLabel(os: OsFinancial): { label: string; className: string } {
    if (os.status === 'paga') return { label: 'Pago', className: 'bg-signal-green-600/10 text-signal-green-600' };
    if (os.status === 'faturada' || os.status === 'aguardando_validacao_pagamento') {
      return { label: 'A receber', className: 'bg-accent-orange/15 text-accent-orange' };
    }
    if (os.status === 'aguardando_confirmacao_cliente') {
      return { label: 'Aguard. cliente', className: 'bg-accent-orange/15 text-accent-orange' };
    }
    if (os.status === 'em_execucao' || os.status === 'finalizada') {
      return { label: 'A faturar', className: 'bg-steel-600/15 text-steel-400' };
    }
    return { label: OS_STATUS_LABELS[os.status] ?? os.status, className: OS_STATUS_COLORS[os.status] ?? '' };
  }

  const exportColumns: ExportColumn[] = [
    { key: 'os', label: 'OS' },
    { key: 'cliente', label: 'Cliente' },
    { key: 'servico', label: 'Serviço' },
    { key: 'status', label: 'Status' },
    { key: 'nf', label: 'NF' },
    { key: 'previsao', label: 'Previsão pgto' },
    { key: 'bruto', label: 'Bruto', currency: true },
    { key: 'taxa_pct', label: 'Desc. gestor %', numeric: true },
    { key: 'taxa', label: 'Desconto gestor', currency: true },
    { key: 'retencao', label: 'Retenção', currency: true },
    { key: 'liquido', label: 'Líquido OS', currency: true },
  ];

  const exportRows = tableRows.map((o) => {
    const line = osLineFinance(o.approved_value ?? 0, feePct, withholdingPct, simplesNacional);
    return {
      os: o.os_number,
      cliente: o.clients?.razao_social ?? '—',
      servico: o.title,
      status: financialLabel(o).label,
      nf: o.invoice_number ?? (nfOsIds.has(o.id) ? 'Anexada' : '—'),
      previsao: dueDateFor(o) ? formatDate(dueDateFor(o)) : '—',
      bruto: line.gross,
      taxa_pct: feePct,
      taxa: line.fee,
      retencao: line.withholding,
      liquido: line.net,
    };
  });

  const exportSummary: ExportSummaryItem[] = [
    { label: 'Bruto', value: formatCurrency(stats.statement.gross) },
    { label: `Desconto Gestor × Credenciado (${feePct.toLocaleString('pt-BR')}%)`, value: formatCurrency(stats.statement.fee) },
    {
      label: simplesNacional ? 'Retenção (Simples Nacional)' : `Retenção impostos federais (${withholdingPct.toLocaleString('pt-BR')}%)`,
      value: simplesNacional ? 'Isento' : formatCurrency(stats.statement.withholding),
    },
    { label: 'Cadastro', value: formatCurrency(stats.statement.cadastro) },
    { label: 'Líquido', value: formatCurrency(stats.statement.net) },
  ];

  if (!profile?.credenciado_id) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <p className="text-steel-400 text-sm">Conta não vinculada a um credenciado. Contate o gestor.</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-500/15 rounded-xl flex items-center justify-center">
            <DollarSign size={20} className="text-emerald-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-fog-100">Extrato financeiro</h1>
            <p className="text-steel-400 text-sm mt-0.5">
              Valor a receber: desconto gestor, retenção federal e cadastro. Fechamento no último dia do mês + {paymentDays} dias.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select value={period} onChange={(e) => setPeriod(e.target.value)} className="form-select w-auto">
            <option value="all">Todos os períodos</option>
            {periodOptions.map((m) => {
              const [y, mo] = m.split('-');
              return <option key={m} value={m}>{`${mo}/${y}`}</option>;
            })}
          </select>
          <button type="button" onClick={() => setExportOpen(true)} className="btn-secondary gap-2">
            <Download size={16} /> Exportar
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'A receber (líquido)',
            value: formatCurrency(stats.aReceberNet),
            color: 'text-accent-orange',
            bg: 'bg-accent-orange/10',
            icon: <Clock size={18} className="text-accent-orange" />,
          },
          {
            label: 'Pago (líquido)',
            value: formatCurrency(stats.pagosNet),
            color: 'text-emerald-400',
            bg: 'bg-emerald-500/15',
            icon: <CheckCircle size={18} className="text-emerald-400" />,
          },
          {
            label: 'Bruto do período',
            value: formatCurrency(stats.statement.gross),
            color: 'text-brass-500',
            bg: 'bg-brass-500/10',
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

      <div className="card p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
        <div>
          <p className="text-xs text-steel-400">Desconto Gestor × Credenciado</p>
          <p className="font-semibold text-fog-100">{feePct.toLocaleString('pt-BR')}% · {formatCurrency(stats.statement.fee)}</p>
        </div>
        <div>
          <p className="text-xs text-steel-400">Retenção impostos federais</p>
          {simplesNacional ? (
            <>
              <p className="font-semibold text-fog-100">Isento</p>
              <p className="text-[11px] text-steel-500 mt-0.5">Simples Nacional</p>
            </>
          ) : (
            <p className="font-semibold text-fog-100">{withholdingPct.toLocaleString('pt-BR')}% · {formatCurrency(stats.statement.withholding)}</p>
          )}
        </div>
        <div>
          <p className="text-xs text-steel-400">Manutenção de cadastro</p>
          <p className="font-semibold text-fog-100">{formatCurrency(stats.statement.cadastro)}</p>
          <p className="text-[11px] text-steel-500 mt-0.5">
            {cadastroMonths.months.length > 0
              ? `${cadastroMonths.months.length} mês(es) com movimento × ${formatCurrency(cadastroFee)}`
              : 'Só incide no mês com NF'}
          </p>
        </div>
        <div>
          <p className="text-xs text-steel-400">Líquido do período</p>
          <p className="font-bold text-fog-100">{formatCurrency(stats.statement.net)}</p>
        </div>
        <div>
          <p className="text-xs text-steel-400">Prazo após fechamento</p>
          <p className="font-semibold text-fog-100">{paymentDays} dias corridos</p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-steel-600/20 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-fog-200">Movimentação</h3>
          <span className="text-xs text-steel-500">{tableRows.length} OS</span>
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-7 h-7 border-2 border-brass-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <HorizontalScrollArea>
            <table className="w-full min-w-[1100px] text-sm table-divider">
              <thead>
                <tr className="bg-navy-800/50 border-b border-steel-600/20">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">OS</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Cliente</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Serviço</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Financeiro</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">NF</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Previsão pgto</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Bruto</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Desc. gestor</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Retenção</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Líquido</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-5 py-10 text-center text-steel-500">
                      Nenhuma OS em execução ou faturada neste período. Finalize o serviço e envie a NF em Solicitações.
                    </td>
                  </tr>
                ) : (
                  tableRows.map((o) => {
                    const fin = financialLabel(o);
                    const due = dueDateFor(o);
                    const overdue = Boolean(
                      due && o.status === 'faturada' && new Date(due + 'T12:00:00') < new Date(new Date().toDateString())
                    );
                    const line = osLineFinance(o.approved_value ?? 0, feePct, withholdingPct, simplesNacional);
                    return (
                      <tr key={o.id} className="table-row-hover">
                        <td className="px-5 py-3 os-ref text-xs">{o.os_number}</td>
                        <td className="px-5 py-3 text-fog-200">{o.clients?.razao_social ?? '—'}</td>
                        <td className="px-5 py-3 text-fog-200 max-w-xs truncate">{o.title}</td>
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
                        <td className="px-5 py-3 text-right text-fog-100">
                          {line.gross > 0 ? formatCurrency(line.gross) : '—'}
                        </td>
                        <td className="px-5 py-3 text-right text-steel-400">
                          {line.gross > 0 ? formatCurrency(line.fee) : '—'}
                        </td>
                        <td className="px-5 py-3 text-right text-steel-400">
                          {line.gross > 0
                            ? (simplesNacional ? 'Isento' : formatCurrency(line.withholding))
                            : '—'}
                        </td>
                        <td className="px-5 py-3 text-right font-bold text-fog-100">
                          {line.gross > 0 ? formatCurrency(line.net) : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </HorizontalScrollArea>
        )}
      </div>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Extrato financeiro da oficina"
        subtitle="Torre Forte — bruto, desconto gestor, retenção e líquido"
        columns={exportColumns}
        rows={exportRows}
        filters={{
          Período: period === 'all' ? 'Todos' : period,
          'Desconto gestor': `${feePct}%`,
          Retenção: simplesNacional ? 'Isento (Simples Nacional)' : `${withholdingPct}%`,
        }}
        summary={exportSummary}
        filename="extrato-financeiro-oficina"
      />
    </div>
  );
}
