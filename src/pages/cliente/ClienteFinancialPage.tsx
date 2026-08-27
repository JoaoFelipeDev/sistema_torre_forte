import { useEffect, useMemo, useState } from 'react';
import { CheckCircle, ClipboardCheck, Clock, DollarSign, FileText, Hourglass, Search, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Contract, ServiceOrder } from '../../types';
import ClientContractSummary from '../../components/financial/ClientContractSummary';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import FleetMobileCard from '../../components/ui/FleetMobileCard';
import {
  CLIENT_OS_BUCKETS,
  ClientOsBucket,
  filterOrdersByClientBucket,
  sumApprovedValue,
} from '../../lib/client-finance';
import { formatCurrency, formatDate, getOsStatusLabel, OS_STATUS_COLORS } from '../../lib/utils';

type OsRow = ServiceOrder & {
  credenciados?: { razao_social: string };
};

const BUCKET_ICONS: Record<ClientOsBucket, LucideIcon> = {
  em_aberto: Clock,
  aguardando_validacao: ClipboardCheck,
  aguardando_nf: FileText,
  faturadas: Wallet,
  pagamento_enviado: Hourglass,
  pagas: CheckCircle,
};

const EMPTY_BUCKET_STATS: Record<ClientOsBucket, { count: number; total: number }> = {
  em_aberto: { count: 0, total: 0 },
  aguardando_validacao: { count: 0, total: 0 },
  aguardando_nf: { count: 0, total: 0 },
  faturadas: { count: 0, total: 0 },
  pagamento_enviado: { count: 0, total: 0 },
  pagas: { count: 0, total: 0 },
};

export default function ClienteFinancialPage() {
  const { profile } = useAuth();
  const [contract, setContract] = useState<Contract | null>(null);
  const [orders, setOrders] = useState<OsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeBucket, setActiveBucket] = useState<ClientOsBucket>('em_aberto');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!profile?.client_id) {
      setLoading(false);
      return;
    }
    void loadData();
  }, [profile?.client_id]);

  async function loadData() {
    setLoading(true);
    const clientId = profile!.client_id!;
    const [ct, os] = await Promise.all([
      supabase
        .from('contracts')
        .select('*')
        .eq('client_id', clientId)
        .eq('status', 'ativo')
        .order('total_value', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('service_orders')
        .select('*, credenciados(razao_social)')
        .eq('client_id', clientId)
        .order('updated_at', { ascending: false }),
    ]);
    setContract((ct.data as Contract | null) ?? null);
    setOrders((os.data ?? []) as OsRow[]);
    setLoading(false);
  }

  const bucketStats = useMemo(() => {
    const stats = { ...EMPTY_BUCKET_STATS };
    for (const bucket of CLIENT_OS_BUCKETS) {
      const list = filterOrdersByClientBucket(orders, bucket.key);
      stats[bucket.key] = { count: list.length, total: sumApprovedValue(list) };
    }
    return stats;
  }, [orders]);

  const filtered = useMemo(() => {
    const inBucket = filterOrdersByClientBucket(orders, activeBucket);
    const q = search.trim().toLowerCase();
    if (!q) return inBucket;
    return inBucket.filter((o) =>
      o.os_number.toLowerCase().includes(q)
      || o.title.toLowerCase().includes(q)
      || (o.credenciados?.razao_social ?? '').toLowerCase().includes(q)
    );
  }, [orders, activeBucket, search]);

  const activeBucketMeta = CLIENT_OS_BUCKETS.find((b) => b.key === activeBucket)!;

  const emptyMessages: Record<ClientOsBucket, string> = {
    em_aberto: 'Nenhuma OS em aberto no momento.',
    aguardando_validacao: 'Nenhuma OS aguardando sua confirmação de serviço.',
    aguardando_nf: 'Nenhuma OS aguardando nota fiscal do credenciado.',
    faturadas: 'Nenhuma OS faturada aguardando pagamento.',
    pagamento_enviado: 'Nenhum comprovante aguardando validação do gestor.',
    pagas: 'Nenhuma OS quitada ainda.',
  };

  function renderStatusBadge(o: OsRow) {
    return (
      <span className={`badge ${OS_STATUS_COLORS[o.status] ?? ''}`}>
        {getOsStatusLabel(o.status, 'cliente')}
      </span>
    );
  }

  function extraFields(o: OsRow): { label: string; value: string }[] {
    if (activeBucket === 'aguardando_validacao') {
      return [
        { label: 'Concluída em', value: o.finished_at ? formatDate(o.finished_at) : '—' },
      ];
    }
    if (activeBucket === 'aguardando_nf') {
      return [
        { label: 'Validada em', value: formatDate(o.client_service_confirmed_at) },
        { label: 'Credenciado', value: o.credenciados?.razao_social ?? '—' },
      ];
    }
    if (activeBucket === 'faturadas') {
      return [
        { label: 'NF', value: o.invoice_number ?? '—' },
        { label: 'Faturada em', value: formatDate(o.invoiced_at ?? o.invoice_submitted_at) },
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
        { label: 'Paga em', value: o.paid_at ? formatDate(o.paid_at) : '—' },
        { label: 'NF', value: o.invoice_number ?? '—' },
      ];
    }
    return [
      { label: 'Abertura', value: formatDate(o.opened_at ?? o.created_at) },
    ];
  }

  if (!profile?.client_id) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <div className="text-center space-y-2">
          <p className="text-steel-600 text-sm">Sua conta não está vinculada a um cliente.</p>
          <p className="text-steel-500 text-xs">Peça ao gestor para vincular seu perfil a um cliente no sistema.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="cliente-financeiro">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-signal-green-600/10 rounded-xl flex items-center justify-center">
          <DollarSign size={20} className="text-signal-green-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-ink">Financeiro</h1>
          <p className="text-ink-muted text-sm mt-0.5">
            Acompanhe suas ordens de serviço por etapa financeira
          </p>
        </div>
      </div>

      {contract && (
        <ClientContractSummary
          contract={contract}
          orders={orders.map((o) => ({
            id: o.id,
            os_number: o.os_number,
            title: o.title,
            status: o.status,
            approved_value: o.approved_value,
          }))}
        />
      )}

      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          Filtrar por status
        </p>
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3"
          role="tablist"
          aria-label="Filtrar OS por status financeiro"
        >
          {CLIENT_OS_BUCKETS.map((bucket) => {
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
                data-testid={`cliente-fin-bucket-${bucket.key}`}
                className={`rounded-xl border-2 px-4 py-3 text-left transition-all ${
                  active
                    ? 'border-brass-500 bg-brass-500/10 shadow-sm ring-1 ring-brass-500/30'
                    : 'border-accent-gray bg-paper hover:border-brass-500/40 hover:bg-canvas'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className={`text-xs font-bold uppercase tracking-wide ${active ? 'text-brass-500' : 'text-ink'}`}>
                      {bucket.shortLabel}
                    </p>
                    <p className="text-[11px] text-ink-muted mt-0.5">({bucket.subtitle})</p>
                  </div>
                  <div className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center ${
                    active ? 'bg-brass-500/15 text-brass-500' : 'bg-canvas text-steel-500'
                  }`}>
                    <Icon size={16} />
                  </div>
                </div>
                <p className="text-2xl font-bold text-ink mt-2">{stat.count}</p>
                <p className="text-xs text-ink-muted mt-1 font-mono">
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
        <p className="text-xs text-ink-muted shrink-0">
          {filtered.length} de {bucketStats[activeBucket].count} OS
        </p>
      </div>

      <ResponsiveListTable
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyMessage={search ? 'Nenhuma OS encontrada para sua busca.' : emptyMessages[activeBucket]}
        mobile={filtered.map((o) => (
          <FleetMobileCard
            key={o.id}
            icon={<span className="font-mono text-xs text-brass-500 font-semibold">{o.os_number}</span>}
            title={o.title}
            subtitle={o.credenciados?.razao_social ?? undefined}
            badge={renderStatusBadge(o)}
            fields={[
              { label: 'Valor', value: o.approved_value ? formatCurrency(o.approved_value) : '—' },
              ...extraFields(o),
            ]}
          />
        ))}
        desktop={(
          <table className="w-full min-w-[720px] text-sm table-divider">
            <thead>
              <tr className="bg-canvas border-b border-accent-gray">
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">OS</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Serviço</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Credenciado</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Status</th>
                {activeBucket === 'aguardando_validacao' && (
                  <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Concluída</th>
                )}
                {activeBucket === 'aguardando_nf' && (
                  <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Validada em</th>
                )}
                {activeBucket === 'faturadas' && (
                  <>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">NF</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Faturada</th>
                  </>
                )}
                {activeBucket === 'pagamento_enviado' && (
                  <>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Enviado em</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Forma</th>
                  </>
                )}
                {activeBucket === 'pagas' && (
                  <>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Paga em</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">NF</th>
                  </>
                )}
                {activeBucket === 'em_aberto' && (
                  <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Abertura</th>
                )}
                <th className="text-right px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Valor</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id} className="table-row-hover">
                  <td className="px-4 py-3 font-mono text-xs text-brass-500 font-semibold">{o.os_number}</td>
                  <td className="px-4 py-3 text-ink max-w-xs truncate">{o.title}</td>
                  <td className="px-4 py-3 text-ink-muted">{o.credenciados?.razao_social ?? '—'}</td>
                  <td className="px-4 py-3">{renderStatusBadge(o)}</td>
                  {activeBucket === 'aguardando_validacao' && (
                    <td className="px-4 py-3 text-ink-muted text-xs">{formatDate(o.finished_at)}</td>
                  )}
                  {activeBucket === 'aguardando_nf' && (
                    <td className="px-4 py-3 text-ink-muted text-xs">
                      {formatDate(o.client_service_confirmed_at)}
                    </td>
                  )}
                  {activeBucket === 'faturadas' && (
                    <>
                      <td className="px-4 py-3 text-ink-muted text-xs">
                        {o.invoice_number ? (
                          <span className="inline-flex items-center gap-1">
                            <FileText size={12} /> {o.invoice_number}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="px-4 py-3 text-ink-muted text-xs">
                        {formatDate(o.invoiced_at ?? o.invoice_submitted_at)}
                      </td>
                    </>
                  )}
                  {activeBucket === 'pagamento_enviado' && (
                    <>
                      <td className="px-4 py-3 text-ink-muted text-xs">
                        {formatDate(o.client_payment_submitted_at)}
                      </td>
                      <td className="px-4 py-3 text-ink-muted text-xs">
                        {o.client_payment_method ?? '—'}
                      </td>
                    </>
                  )}
                  {activeBucket === 'pagas' && (
                    <>
                      <td className="px-4 py-3 text-ink-muted text-xs">
                        <span className="inline-flex items-center gap-1 text-signal-green-600">
                          <CheckCircle size={12} /> {formatDate(o.paid_at)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-ink-muted text-xs">{o.invoice_number ?? '—'}</td>
                    </>
                  )}
                  {activeBucket === 'em_aberto' && (
                    <td className="px-4 py-3 text-ink-muted text-xs">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} /> {formatDate(o.opened_at ?? o.created_at)}
                      </span>
                    </td>
                  )}
                  <td className="px-4 py-3 text-right font-mono text-ink">
                    {o.approved_value ? formatCurrency(o.approved_value) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      />
    </div>
  );
}
