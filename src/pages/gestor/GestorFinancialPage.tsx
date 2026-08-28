import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, CheckCircle, Clock, DollarSign, Download, RotateCcw,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ClientSummary, Credenciado, ServiceOrder } from '../../types';
import ExportModal from '../../components/ExportModal';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import RegisterOsPaymentModal from '../../components/financial/RegisterOsPaymentModal';
import ValidateOsPaymentModal from '../../components/financial/ValidateOsPaymentModal';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast } from '../../lib/toast';
import type { ExportColumn, ExportSummaryItem } from '../../lib/export';
import { formatCurrency, formatDate } from '../../lib/utils';
import { isOsOverdue, osDueDate } from '../../lib/os-workflow';
import { osLineFinance } from '../../lib/credenciado-finance';

type OsPayable = ServiceOrder & {
  clients?: { razao_social: string };
  credenciados?: Pick<Credenciado, 'id' | 'razao_social' | 'torre_fee_percent' | 'payment_days_after_close'>;
  contracts?: { contract_number: string };
};

type PayFilter = 'all' | 'a_pagar' | 'atrasada' | 'aguardando_validacao' | 'paga';

function currentYearMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function GestorFinancialPage() {
  const [orders, setOrders] = useState<OsPayable[]>([]);
  const [credenciados, setCredenciados] = useState<Credenciado[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  const [period, setPeriod] = useState(currentYearMonth());
  const [credFilter, setCredFilter] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<PayFilter>('all');
  const [search, setSearch] = useState('');
  const [paymentOs, setPaymentOs] = useState<OsPayable | null>(null);
  const [validatePaymentOs, setValidatePaymentOs] = useState<OsPayable | null>(null);
  const { confirm } = useConfirm();

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: osData }, { data: credData }, { data: clientData }] = await Promise.all([
      supabase
        .from('service_orders')
        .select('*, clients(razao_social), credenciados(id, razao_social, torre_fee_percent, payment_days_after_close), contracts(contract_number)')
        .in('status', ['faturada', 'aguardando_validacao_pagamento', 'paga'])
        .order('invoiced_at', { ascending: false, nullsFirst: false }),
      supabase.from('credenciados').select('*').eq('status', 'ativo').order('razao_social'),
      supabase.from('clients').select('id, razao_social').order('razao_social'),
    ]);
    setOrders((osData as OsPayable[]) ?? []);
    setCredenciados((credData as Credenciado[]) ?? []);
    setClients((clientData as ClientSummary[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const credMap = useMemo(() => {
    const map = new Map<string, Credenciado>();
    for (const c of credenciados) map.set(c.id, c);
    return map;
  }, [credenciados]);

  function feePctFor(os: OsPayable) {
    return os.credenciados?.torre_fee_percent ?? credMap.get(os.credenciado_id ?? '')?.torre_fee_percent ?? 0;
  }

  function paymentDaysFor(os: OsPayable) {
    return os.credenciados?.payment_days_after_close
      ?? credMap.get(os.credenciado_id ?? '')?.payment_days_after_close
      ?? 45;
  }

  const filtered = useMemo(() => orders.filter((o) => {
    const q = search.toLowerCase();
    if (q && !o.os_number.toLowerCase().includes(q)
      && !o.title.toLowerCase().includes(q)
      && !(o.clients?.razao_social ?? '').toLowerCase().includes(q)
      && !(o.credenciados?.razao_social ?? '').toLowerCase().includes(q)) {
      return false;
    }
    if (credFilter && o.credenciado_id !== credFilter) return false;
    if (clientFilter && o.client_id !== clientFilter) return false;

    const refDate = o.invoiced_at ?? o.paid_at ?? o.created_at;
    if (period && refDate && !refDate.startsWith(period)) return false;

    const overdue = isOsOverdue(o, paymentDaysFor(o));
    if (statusFilter === 'a_pagar') {
      return (o.status === 'faturada' || o.status === 'aguardando_validacao_pagamento') && !overdue;
    }
    if (statusFilter === 'atrasada') {
      return (o.status === 'faturada' || o.status === 'aguardando_validacao_pagamento') && overdue;
    }
    if (statusFilter === 'aguardando_validacao') return o.status === 'aguardando_validacao_pagamento';
    if (statusFilter === 'paga') return o.status === 'paga';
    return true;
  }), [orders, search, credFilter, clientFilter, period, statusFilter, credMap]);

  const stats = useMemo(() => {
    const abertas = orders.filter((o) =>
      o.status === 'faturada' || o.status === 'aguardando_validacao_pagamento'
    );
    const aguardandoValidacao = orders.filter((o) => o.status === 'aguardando_validacao_pagamento');
    const pagasMes = orders.filter((o) => {
      if (o.status !== 'paga' || !o.paid_at) return false;
      return o.paid_at.startsWith(period || currentYearMonth());
    });

    let aPagar = 0;
    let vencido = 0;
    for (const o of abertas) {
      const line = osLineFinance(o.approved_value ?? 0, feePctFor(o));
      if (isOsOverdue(o, paymentDaysFor(o))) vencido += line.net;
      else aPagar += line.net;
    }

    const pagoMes = pagasMes.reduce((s, o) => s + osLineFinance(o.approved_value ?? 0, feePctFor(o)).net, 0);

    return {
      aPagar,
      vencido,
      pagoMes,
      faturadasCount: abertas.length,
      aguardandoValidacaoCount: aguardandoValidacao.length,
      pagasMesCount: pagasMes.length,
    };
  }, [orders, period, credMap]);

  async function handleRevertPayment(os: OsPayable) {
    const ok = await confirm({
      title: 'Reverter pagamento?',
      description: `A OS ${os.os_number} voltará para "Faturada" e o valor será removido do total pago ao credenciado.`,
      confirmLabel: 'Reverter',
    });
    if (!ok) return;
    const { error } = await supabase.rpc('revert_os_payment', { p_os_id: os.id });
    if (error) { toast.error(error.message); return; }
    toast.success('Pagamento revertido. OS voltou para faturada.');
    void load();
  }

  function payLabel(os: OsPayable) {
    if (os.status === 'paga') return { label: 'Paga', className: 'bg-signal-green-600/10 text-signal-green-600' };
    if (os.status === 'aguardando_validacao_pagamento') {
      return { label: 'Validar comprovante', className: 'bg-accent-orange/15 text-accent-orange' };
    }
    if (isOsOverdue(os, paymentDaysFor(os))) {
      return { label: 'Atrasada', className: 'bg-signal-red-600/10 text-signal-red-600' };
    }
    return { label: 'A pagar', className: 'bg-accent-orange/15 text-accent-orange' };
  }

  const exportColumns: ExportColumn[] = [
    { key: 'os', label: 'OS' },
    { key: 'credenciado', label: 'Credenciado' },
    { key: 'cliente', label: 'Cliente' },
    { key: 'status', label: 'Status' },
    { key: 'faturado', label: 'Faturado em' },
    { key: 'vencimento', label: 'Vencimento' },
    { key: 'pago', label: 'Pago em' },
    { key: 'bruto', label: 'Bruto', currency: true },
    { key: 'liquido', label: 'Líquido', currency: true },
  ];

  const exportRows = filtered.map((o) => {
    const line = osLineFinance(o.approved_value ?? 0, feePctFor(o));
    const badge = payLabel(o);
    return {
      os: o.os_number,
      credenciado: o.credenciados?.razao_social ?? '—',
      cliente: o.clients?.razao_social ?? '—',
      status: badge.label,
      faturado: formatDate(o.invoiced_at ?? o.invoice_submitted_at),
      vencimento: formatDate(osDueDate(o, paymentDaysFor(o))),
      pago: formatDate(o.paid_at),
      bruto: line.gross,
      liquido: line.net,
    };
  });

  const exportSummary: ExportSummaryItem[] = [
    { label: 'A pagar (no prazo)', value: formatCurrency(stats.aPagar) },
    { label: 'Vencido', value: formatCurrency(stats.vencido) },
    { label: 'Pago no mês', value: formatCurrency(stats.pagoMes) },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-500/15 rounded-xl flex items-center justify-center">
            <DollarSign size={20} className="text-emerald-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-fog-100">Financeiro</h1>
            <p className="text-steel-400 text-sm">Contas a pagar aos credenciados</p>
          </div>
        </div>
        <button type="button" onClick={() => setExportOpen(true)} className="btn-secondary">
          <Download size={16} /> Exportar
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1 flex items-center gap-1"><Clock size={14} /> A pagar</p>
          <p className="text-2xl font-bold text-accent-orange">{formatCurrency(stats.aPagar)}</p>
          <p className="text-xs text-steel-500 mt-1">{stats.faturadasCount} OS faturada(s)</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1 flex items-center gap-1"><AlertTriangle size={14} /> Vencido</p>
          <p className="text-2xl font-bold text-red-400">{formatCurrency(stats.vencido)}</p>
          <p className="text-xs text-steel-500 mt-1">Inadimplência ao credenciado</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1 flex items-center gap-1"><CheckCircle size={14} /> Pago no mês</p>
          <p className="text-2xl font-bold text-emerald-400">{formatCurrency(stats.pagoMes)}</p>
          <p className="text-xs text-steel-500 mt-1">{stats.pagasMesCount} pagamento(s)</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Período</p>
          <input
            type="month"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="form-input mt-1"
          />
        </div>
      </div>

      <div className="card p-4 flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="form-input flex-1 min-w-[180px]"
          placeholder="Buscar OS, credenciado ou cliente..."
        />
        <select value={credFilter} onChange={(e) => setCredFilter(e.target.value)} className="form-input w-auto min-w-[160px]">
          <option value="">Todos credenciados</option>
          {credenciados.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
        </select>
        <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className="form-input w-auto min-w-[160px]">
          <option value="">Todos clientes</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as PayFilter)} className="form-input w-auto">
          <option value="all">Todos status</option>
          <option value="a_pagar">A pagar</option>
          <option value="aguardando_validacao">Aguardando validação</option>
          <option value="atrasada">Atrasadas</option>
          <option value="paga">Pagas</option>
        </select>
      </div>

      <ResponsiveListTable
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyMessage="Nenhuma OS faturada ou paga encontrada."
        mobile={filtered.map((o) => {
          const badge = payLabel(o);
          const line = osLineFinance(o.approved_value ?? 0, feePctFor(o));
          return (
            <div key={o.id} className="card p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-brass-500 font-semibold">{o.os_number}</p>
                  <p className="font-medium text-fog-100">{o.title}</p>
                </div>
                <span className={`badge ${badge.className}`}>{badge.label}</span>
              </div>
              <p className="text-sm text-steel-400">{o.credenciados?.razao_social ?? '—'}</p>
              <div className="flex justify-between text-sm">
                <span className="text-steel-500">Líquido</span>
                <span className="font-medium text-fog-100">{formatCurrency(line.net)}</span>
              </div>
              <div className="flex justify-between items-center text-xs text-steel-500">
                <span>Venc.: {formatDate(osDueDate(o, paymentDaysFor(o)))}</span>
                {o.status === 'aguardando_validacao_pagamento' && (
                  <button type="button" className="text-accent-orange font-medium" onClick={() => setValidatePaymentOs(o)}>
                    Validar comprovante
                  </button>
                )}
                {o.status === 'faturada' && (
                  <button type="button" className="text-brass-500 font-medium" onClick={() => setPaymentOs(o)}>
                    Registrar pagamento
                  </button>
                )}
                {o.status === 'paga' && (
                  <button
                    type="button"
                    className="flex items-center gap-1 text-steel-400 font-medium"
                    onClick={() => void handleRevertPayment(o)}
                  >
                    <RotateCcw size={12} /> Reverter
                  </button>
                )}
              </div>
            </div>
          );
        })}
        desktop={(
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-divider">
                <thead>
                  <tr className="bg-navy-800/50 border-b border-steel-600/20">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">OS</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Credenciado</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Cliente</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Faturado</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Vencimento</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Líquido</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((o) => {
                    const badge = payLabel(o);
                    const line = osLineFinance(o.approved_value ?? 0, feePctFor(o));
                    return (
                      <tr key={o.id} className="table-row-hover">
                        <td className="px-4 py-3 font-mono text-xs text-brass-500 font-semibold">{o.os_number}</td>
                        <td className="px-4 py-3 text-fog-100 max-w-[140px] truncate">{o.credenciados?.razao_social ?? '—'}</td>
                        <td className="px-4 py-3 text-steel-400 max-w-[140px] truncate">{o.clients?.razao_social ?? '—'}</td>
                        <td className="px-4 py-3"><span className={`badge ${badge.className}`}>{badge.label}</span></td>
                        <td className="px-4 py-3 text-steel-400 text-xs">{formatDate(o.invoiced_at ?? o.invoice_submitted_at)}</td>
                        <td className="px-4 py-3 text-steel-400 text-xs">{formatDate(osDueDate(o, paymentDaysFor(o)))}</td>
                        <td className="px-4 py-3 text-right font-medium text-fog-100">{formatCurrency(line.net)}</td>
                        <td className="px-4 py-3 text-right">
                          {o.status === 'aguardando_validacao_pagamento' && (
                            <button
                              type="button"
                              className="btn-secondary text-xs py-1.5"
                              onClick={() => setValidatePaymentOs(o)}
                            >
                              Validar comprovante
                            </button>
                          )}
                          {o.status === 'faturada' && (
                            <button type="button" className="btn-secondary text-xs py-1.5" onClick={() => setPaymentOs(o)}>
                              Registrar pagamento
                            </button>
                          )}
                          {o.status === 'paga' && (
                            <div className="flex items-center justify-end gap-2">
                              {o.paid_at && (
                                <span className="text-xs text-steel-500">Pago {formatDate(o.paid_at)}</span>
                              )}
                              <button
                                type="button"
                                className="btn-icon"
                                title="Reverter pagamento"
                                onClick={() => void handleRevertPayment(o)}
                              >
                                <RotateCcw size={15} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      />

      <RegisterOsPaymentModal
        open={!!paymentOs}
        onClose={() => setPaymentOs(null)}
        os={paymentOs}
        onSuccess={() => { void load(); setPaymentOs(null); }}
      />

      <ValidateOsPaymentModal
        open={!!validatePaymentOs}
        onClose={() => setValidatePaymentOs(null)}
        os={validatePaymentOs}
        onSuccess={() => { void load(); setValidatePaymentOs(null); }}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Financeiro — Contas a pagar"
        subtitle="Pagamentos aos credenciados"
        columns={exportColumns}
        rows={exportRows}
        summary={exportSummary}
        filters={{
          Período: period,
          Status: statusFilter === 'all' ? 'Todos' : statusFilter,
        }}
        filename="financeiro-contas-a-pagar"
      />
    </div>
  );
}
