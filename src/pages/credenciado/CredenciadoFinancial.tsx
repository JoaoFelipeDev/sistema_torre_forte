import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle, ClipboardCheck, Clock, DollarSign, Download, FileText, Hourglass, Search, Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Credenciado, ServiceOrder } from '../../types';
import { OS_STATUS_COLORS, formatCurrency, formatDate, getOsStatusLabel } from '../../lib/utils';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn, ExportSummaryItem } from '../../lib/export';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import FleetMobileCard from '../../components/ui/FleetMobileCard';
import {
  CREDENCIADO_OS_BUCKETS,
  DEFAULT_TAX_WITHHOLDING_PERCENT,
  buildMonthlySettlements,
  computePaymentDueDate,
  filterOrdersByCredenciadoBucket,
  formatISODateBR,
  monthKeyFromDate,
  osLineFinance,
  sumSettlements,
  type CredenciadoOsBucket,
} from '../../lib/credenciado-finance';
import CredenciadoPaymentReport from '../../components/financial/CredenciadoPaymentReport';

type OsFinancial = ServiceOrder & {
  clients?: { razao_social: string };
};

const BUCKET_ICONS: Record<CredenciadoOsBucket, LucideIcon> = {
  em_aberto: Clock,
  aguardando_validacao: ClipboardCheck,
  aguardando_nf: FileText,
  faturadas: Wallet,
  pagamento_enviado: Hourglass,
  pagas: CheckCircle,
};

const EMPTY_BUCKET_STATS: Record<CredenciadoOsBucket, { count: number; total: number }> = {
  em_aberto: { count: 0, total: 0 },
  aguardando_validacao: { count: 0, total: 0 },
  aguardando_nf: { count: 0, total: 0 },
  faturadas: { count: 0, total: 0 },
  pagamento_enviado: { count: 0, total: 0 },
  pagas: { count: 0, total: 0 },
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
  const [activeBucket, setActiveBucket] = useState<CredenciadoOsBucket>('em_aberto');
  const [search, setSearch] = useState('');
  const [expandedSettlement, setExpandedSettlement] = useState<string | null>(null);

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

  function lineOf(os: OsFinancial) {
    return osLineFinance(os.approved_value ?? 0, feePct, withholdingPct, simplesNacional);
  }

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

  const billedOrders = useMemo(
    () => periodOrders.filter((o) =>
      o.status === 'faturada'
      || o.status === 'aguardando_validacao_pagamento'
      || o.status === 'paga'
    ),
    [periodOrders],
  );

  const settlements = useMemo(
    () => buildMonthlySettlements(billedOrders, {
      torre_fee_percent: feePct,
      cadastro_fee: cadastroFee,
      tax_withholding_percent: withholdingPct,
      simples_nacional: simplesNacional,
      payment_days_after_close: paymentDays,
    }),
    [billedOrders, feePct, cadastroFee, withholdingPct, simplesNacional, paymentDays],
  );

  const settlementTotals = useMemo(() => sumSettlements(settlements), [settlements]);

  const ordersByPeriod = useMemo(() => {
    const map: Record<string, OsFinancial[]> = {};
    for (const row of settlements) {
      map[row.periodKey] = billedOrders.filter((o) => row.osIds.includes(o.id));
    }
    return map;
  }, [settlements, billedOrders]);

  const bucketStats = useMemo(() => {
    const stats = { ...EMPTY_BUCKET_STATS };
    for (const bucket of CREDENCIADO_OS_BUCKETS) {
      const list = filterOrdersByCredenciadoBucket(periodOrders, bucket.key);
      stats[bucket.key] = {
        count: list.length,
        total: list.reduce((sum, o) => sum + lineOf(o).net, 0),
      };
    }
    return stats;
  }, [periodOrders, feePct, withholdingPct, simplesNacional]);

  const filtered = useMemo(() => {
    const inBucket = filterOrdersByCredenciadoBucket(periodOrders, activeBucket);
    const q = search.trim().toLowerCase();
    if (!q) return inBucket;
    return inBucket.filter((o) =>
      o.os_number.toLowerCase().includes(q)
      || o.title.toLowerCase().includes(q)
      || (o.clients?.razao_social ?? '').toLowerCase().includes(q)
    );
  }, [periodOrders, activeBucket, search]);

  const activeBucketMeta = CREDENCIADO_OS_BUCKETS.find((b) => b.key === activeBucket)!;

  const emptyMessages: Record<CredenciadoOsBucket, string> = {
    em_aberto: 'Nenhuma OS em andamento no momento.',
    aguardando_validacao: 'Nenhuma OS aguardando confirmação do cliente.',
    aguardando_nf: 'Nenhuma OS pronta para envio de nota fiscal.',
    faturadas: 'Nenhuma OS a receber no momento.',
    pagamento_enviado: 'Nenhum comprovante aguardando validação do gestor.',
    pagas: 'Nenhuma OS recebida ainda.',
  };

  function dueDateFor(os: OsFinancial): string | null {
    if (os.payment_due_date) return os.payment_due_date;
    const from = os.invoiced_at ?? os.invoice_submitted_at;
    const computed = computePaymentDueDate(from, paymentDays);
    return computed ? computed.toISOString().slice(0, 10) : null;
  }

  function renderStatusBadge(o: OsFinancial) {
    return (
      <span className={`badge ${OS_STATUS_COLORS[o.status] ?? ''}`}>
        {getOsStatusLabel(o.status, 'credenciado')}
      </span>
    );
  }

  function extraFields(o: OsFinancial): { label: string; value: string }[] {
    if (activeBucket === 'aguardando_validacao') {
      return [{ label: 'Concluída em', value: o.finished_at ? formatDate(o.finished_at) : '—' }];
    }
    if (activeBucket === 'aguardando_nf') {
      return [{ label: 'Validada em', value: formatDate(o.client_service_confirmed_at) }];
    }
    if (activeBucket === 'faturadas') {
      const due = dueDateFor(o);
      return [
        { label: 'NF', value: o.invoice_number ?? (nfOsIds.has(o.id) ? 'Anexada' : '—') },
        { label: 'Previsão', value: due ? formatDate(due) : '—' },
      ];
    }
    if (activeBucket === 'pagamento_enviado') {
      return [
        { label: 'Enviado em', value: formatDate(o.client_payment_submitted_at) },
        { label: 'Forma', value: o.client_payment_method ?? '—' },
      ];
    }
    if (activeBucket === 'pagas') {
      return [
        { label: 'Recebida em', value: o.paid_at ? formatDate(o.paid_at) : '—' },
        { label: 'NF', value: o.invoice_number ?? '—' },
      ];
    }
    return [{ label: 'Abertura', value: formatDate(o.opened_at ?? o.created_at) }];
  }

  const exportColumns: ExportColumn[] = [
    { key: 'codigo', label: 'Código da fatura' },
    { key: 'parcela', label: 'Parcela', numeric: true },
    { key: 'inicio', label: 'Data inicial' },
    { key: 'fim', label: 'Data final' },
    { key: 'previsao', label: 'Data prevista pagamento' },
    { key: 'os', label: 'Qtd. OS', numeric: true },
    { key: 'bruto', label: 'Valor bruto', currency: true },
    { key: 'taxa_pct', label: 'Taxa ADM (%)', numeric: true },
    { key: 'taxa', label: 'Taxa ADM', currency: true },
    { key: 'total_apos_taxa', label: 'Total após taxa', currency: true },
    { key: 'retencao_pct', label: 'Retenção (%)', numeric: true },
    { key: 'retencao', label: 'Retenção', currency: true },
    { key: 'cadastro', label: 'Tarifa manutenção de cadastro', currency: true },
    { key: 'liquido', label: 'Valor líquido a receber', currency: true },
  ];

  const exportRows = settlements.map((row) => ({
    codigo: row.invoiceCode,
    parcela: row.parcel,
    inicio: formatISODateBR(row.startDate),
    fim: formatISODateBR(row.endDate),
    previsao: formatISODateBR(row.paymentDue),
    os: row.osCount,
    bruto: row.gross,
    taxa_pct: row.feePct,
    taxa: -row.fee,
    total_apos_taxa: row.afterFee,
    retencao_pct: simplesNacional ? 0 : row.withholdingPct,
    retencao: simplesNacional ? 0 : -row.withholding,
    cadastro: -row.cadastro,
    liquido: row.net,
  }));

  const exportSummary: ExportSummaryItem[] = [
    { label: 'Total valor bruto', value: formatCurrency(settlementTotals.gross) },
    { label: `Total taxa ADM (${feePct.toLocaleString('pt-BR')}%)`, value: formatCurrency(settlementTotals.fee) },
    {
      label: simplesNacional ? 'Total retenção (Simples Nacional)' : `Total retenção (${withholdingPct.toLocaleString('pt-BR')}%)`,
      value: simplesNacional ? 'Isento' : formatCurrency(settlementTotals.withholding),
    },
    { label: 'Total manutenção de cadastro', value: formatCurrency(settlementTotals.cadastro) },
    { label: 'Total de descontos', value: formatCurrency(settlementTotals.discounts) },
    { label: 'Total valor líquido a receber', value: formatCurrency(settlementTotals.net) },
  ];

  if (!profile?.credenciado_id) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <p className="text-steel-400 text-sm">Conta não vinculada a um credenciado. Contate o gestor.</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="credenciado-financeiro">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-signal-green-600/10 rounded-xl flex items-center justify-center">
            <DollarSign size={20} className="text-signal-green-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-fog-100">Financeiro</h1>
            <p className="text-steel-400 text-sm mt-0.5">
              Pagamentos do estabelecimento: bruto, taxas e o que você recebe no final. Fechamento no último dia do mês + {paymentDays} dias.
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

      <div className="card p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
        <div>
          <p className="text-xs text-steel-400">Valor bruto</p>
          <p className="font-semibold text-fog-100">{formatCurrency(settlementTotals.gross)}</p>
        </div>
        <div>
          <p className="text-xs text-steel-400">Desconto Gestor × Credenciado</p>
          <p className="font-semibold text-fog-100">{feePct.toLocaleString('pt-BR')}% · {formatCurrency(settlementTotals.fee)}</p>
        </div>
        <div>
          <p className="text-xs text-steel-400">Retenção impostos federais</p>
          {simplesNacional ? (
            <>
              <p className="font-semibold text-fog-100">Isento</p>
              <p className="text-[11px] text-steel-500 mt-0.5">Simples Nacional</p>
            </>
          ) : (
            <p className="font-semibold text-fog-100">{withholdingPct.toLocaleString('pt-BR')}% · {formatCurrency(settlementTotals.withholding)}</p>
          )}
        </div>
        <div>
          <p className="text-xs text-steel-400">Manutenção de cadastro</p>
          <p className="font-semibold text-fog-100">{formatCurrency(settlementTotals.cadastro)}</p>
          <p className="text-[11px] text-steel-500 mt-0.5">
            {settlements.filter((row) => row.cadastro > 0).length > 0
              ? `${settlements.filter((row) => row.cadastro > 0).length} competência(s) × ${formatCurrency(cadastroFee)}`
              : 'Só no mês com serviço faturado'}
          </p>
        </div>
        <div>
          <p className="text-xs text-steel-400">Líquido do período</p>
          <p className="font-bold text-fog-100">{formatCurrency(settlementTotals.net)}</p>
        </div>
      </div>

      <CredenciadoPaymentReport
        credName={cred?.razao_social ?? 'Estabelecimento'}
        credCnpj={cred?.cnpj}
        cadastroFee={cadastroFee}
        feePct={feePct}
        withholdingPct={withholdingPct}
        simplesNacional={simplesNacional}
        rows={settlements}
        totals={settlementTotals}
        ordersByPeriod={ordersByPeriod}
        expandedKey={expandedSettlement}
        onToggle={(key) => setExpandedSettlement((prev) => (prev === key ? null : key))}
      />

      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-steel-400">
          Acompanhar OS por status
        </p>
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3"
          role="tablist"
          aria-label="Filtrar OS por status financeiro"
        >
          {CREDENCIADO_OS_BUCKETS.map((bucket) => {
            const stat = bucketStats[bucket.key];
            const active = activeBucket === bucket.key;
            const Icon = BUCKET_ICONS[bucket.key];
            return (
              <button
                key={bucket.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveBucket(bucket.key)}
                data-testid={`credenciado-fin-bucket-${bucket.key}`}
                className={`rounded-xl border-2 px-4 py-3 text-left transition-all ${
                  active
                    ? 'border-brass-500 bg-brass-500/10 shadow-sm ring-1 ring-brass-500/30'
                    : 'border-steel-600/30 bg-navy-800/40 hover:border-brass-500/40 hover:bg-navy-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className={`text-xs font-bold uppercase tracking-wide ${active ? 'text-brass-500' : 'text-fog-100'}`}>
                      {bucket.shortLabel}
                    </p>
                    <p className="text-[11px] text-steel-400 mt-0.5">({bucket.subtitle})</p>
                  </div>
                  <div className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center ${
                    active ? 'bg-brass-500/15 text-brass-500' : 'bg-navy-900 text-steel-400'
                  }`}>
                    <Icon size={16} />
                  </div>
                </div>
                <p className="text-2xl font-bold text-fog-100 mt-2">{stat.count}</p>
                <p className="text-xs text-steel-400 mt-1 font-mono">
                  {stat.total > 0 ? formatCurrency(stat.total) : '—'}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-input pl-9"
            placeholder={`Buscar em ${activeBucketMeta.shortLabel.toLowerCase()}...`}
          />
        </div>
        <p className="text-xs text-steel-400 shrink-0">
          {filtered.length} de {bucketStats[activeBucket].count} OS
        </p>
      </div>

      <ResponsiveListTable
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyMessage={search ? 'Nenhuma OS encontrada para sua busca.' : emptyMessages[activeBucket]}
        mobile={filtered.map((o) => {
          const line = lineOf(o);
          return (
            <FleetMobileCard
              key={o.id}
              icon={<span className="os-ref text-xs">{o.os_number}</span>}
              title={o.title}
              subtitle={o.clients?.razao_social ?? undefined}
              badge={renderStatusBadge(o)}
              fields={[
                { label: 'Você recebe', value: line.gross > 0 ? formatCurrency(line.net) : '—' },
                ...extraFields(o),
              ]}
            />
          );
        })}
        desktop={(
          <table className="w-full min-w-[780px] text-sm table-divider">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">OS</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Serviço</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Cliente</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                {activeBucket === 'aguardando_validacao' && (
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Concluída</th>
                )}
                {activeBucket === 'aguardando_nf' && (
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Validada em</th>
                )}
                {activeBucket === 'faturadas' && (
                  <>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">NF</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Previsão</th>
                  </>
                )}
                {activeBucket === 'pagamento_enviado' && (
                  <>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Enviado em</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Forma</th>
                  </>
                )}
                {activeBucket === 'pagas' && (
                  <>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Recebida em</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">NF</th>
                  </>
                )}
                {activeBucket === 'em_aberto' && (
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Abertura</th>
                )}
                <th className="text-right px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Você recebe</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => {
                const line = lineOf(o);
                const due = dueDateFor(o);
                const overdue = Boolean(
                  due && o.status === 'faturada' && new Date(due + 'T12:00:00') < new Date(new Date().toDateString()),
                );
                return (
                  <tr key={o.id} className="table-row-hover">
                    <td className="px-4 py-3 os-ref text-xs">{o.os_number}</td>
                    <td className="px-4 py-3 text-fog-200 max-w-xs truncate">{o.title}</td>
                    <td className="px-4 py-3 text-steel-400">{o.clients?.razao_social ?? '—'}</td>
                    <td className="px-4 py-3">{renderStatusBadge(o)}</td>
                    {activeBucket === 'aguardando_validacao' && (
                      <td className="px-4 py-3 text-steel-400 text-xs">{formatDate(o.finished_at)}</td>
                    )}
                    {activeBucket === 'aguardando_nf' && (
                      <td className="px-4 py-3 text-steel-400 text-xs">
                        {formatDate(o.client_service_confirmed_at)}
                      </td>
                    )}
                    {activeBucket === 'faturadas' && (
                      <>
                        <td className="px-4 py-3 text-steel-400 text-xs">
                          {o.invoice_number ? (
                            <span className="inline-flex items-center gap-1">
                              <FileText size={12} /> {o.invoice_number}
                            </span>
                          ) : (nfOsIds.has(o.id) ? 'Anexada' : '—')}
                        </td>
                        <td className={`px-4 py-3 text-xs font-mono ${overdue ? 'text-signal-red-600 font-semibold' : 'text-steel-400'}`}>
                          {due ? (
                            <>
                              {formatDate(due)}
                              {overdue && <span className="block text-[10px]">Em atraso</span>}
                            </>
                          ) : '—'}
                        </td>
                      </>
                    )}
                    {activeBucket === 'pagamento_enviado' && (
                      <>
                        <td className="px-4 py-3 text-steel-400 text-xs">
                          {formatDate(o.client_payment_submitted_at)}
                        </td>
                        <td className="px-4 py-3 text-steel-400 text-xs">
                          {o.client_payment_method ?? '—'}
                        </td>
                      </>
                    )}
                    {activeBucket === 'pagas' && (
                      <>
                        <td className="px-4 py-3 text-steel-400 text-xs">
                          <span className="inline-flex items-center gap-1 text-signal-green-600">
                            <CheckCircle size={12} /> {formatDate(o.paid_at)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-steel-400 text-xs">{o.invoice_number ?? '—'}</td>
                      </>
                    )}
                    {activeBucket === 'em_aberto' && (
                      <td className="px-4 py-3 text-steel-400 text-xs">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} /> {formatDate(o.opened_at ?? o.created_at)}
                        </span>
                      </td>
                    )}
                    <td className="px-4 py-3 text-right font-mono text-fog-100">
                      {line.gross > 0 ? formatCurrency(line.net) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Pagamentos do estabelecimento"
        subtitle={`${cred?.razao_social ?? 'Oficina'} — competências, taxas e líquido a receber`}
        columns={exportColumns}
        rows={exportRows}
        filters={{
          Período: period === 'all' ? 'Todos' : period,
          'Desconto gestor': `${feePct}%`,
          Retenção: simplesNacional ? 'Isento (Simples Nacional)' : `${withholdingPct}%`,
          'Manutenção de cadastro': formatCurrency(cadastroFee),
        }}
        summary={exportSummary}
        filename="pagamentos-estabelecimento"
      />
    </div>
  );
}
