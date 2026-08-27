import { useEffect, useMemo, useState } from 'react';
import { CheckCircle, Clock, DollarSign, FileText, Search } from 'lucide-react';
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
    const stats: Record<ClientOsBucket, { count: number; total: number }> = {
      em_aberto: { count: 0, total: 0 },
      finalizadas: { count: 0, total: 0 },
      faturadas: { count: 0, total: 0 },
      pagas: { count: 0, total: 0 },
    };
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

  const emptyMessages: Record<ClientOsBucket, string> = {
    em_aberto: 'Nenhuma OS em aberto no momento.',
    finalizadas: 'Nenhuma OS finalizada aguardando nota fiscal.',
    faturadas: 'Nenhuma OS faturada aguardando pagamento.',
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
    if (activeBucket === 'finalizadas') {
      return [
        { label: 'Finalizada em', value: o.finished_at ? formatDate(o.finished_at) : '—' },
      ];
    }
    if (activeBucket === 'faturadas') {
      return [
        { label: 'NF', value: o.invoice_number ?? '—' },
        { label: 'Faturada em', value: formatDate(o.invoiced_at ?? o.invoice_submitted_at) },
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
        <div className="w-10 h-10 bg-emerald-500/15 rounded-xl flex items-center justify-center">
          <DollarSign size={20} className="text-emerald-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Financeiro</h1>
          <p className="text-steel-400 text-sm mt-0.5">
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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {CLIENT_OS_BUCKETS.map((bucket) => {
          const stat = bucketStats[bucket.key];
          const active = activeBucket === bucket.key;
          return (
            <button
              key={bucket.key}
              type="button"
              onClick={() => setActiveBucket(bucket.key)}
              data-testid={`cliente-fin-bucket-${bucket.key}`}
              className={`card p-4 text-left transition-colors ${
                active ? 'ring-2 ring-brass-500/60 bg-brass-500/5' : 'hover:bg-navy-800/40'
              }`}
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-steel-400">
                OS {bucket.label}
              </p>
              <p className="text-[11px] text-steel-500 mt-0.5">({bucket.subtitle})</p>
              <p className="text-2xl font-bold text-fog-100 mt-2">{stat.count}</p>
              <p className="text-xs text-steel-400 mt-1 font-mono">
                {stat.total > 0 ? formatCurrency(stat.total) : '—'}
              </p>
            </button>
          );
        })}
      </div>

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="form-input pl-9"
          placeholder="Buscar por OS, serviço ou credenciado..."
        />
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
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">OS</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Serviço</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Credenciado</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                {activeBucket === 'finalizadas' && (
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Finalizada</th>
                )}
                {activeBucket === 'faturadas' && (
                  <>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">NF</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Faturada</th>
                  </>
                )}
                {activeBucket === 'pagas' && (
                  <>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Paga em</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">NF</th>
                  </>
                )}
                {activeBucket === 'em_aberto' && (
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Abertura</th>
                )}
                <th className="text-right px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Valor</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id} className="table-row-hover">
                  <td className="px-4 py-3 font-mono text-xs text-cyan-300 font-semibold">{o.os_number}</td>
                  <td className="px-4 py-3 text-fog-200 max-w-xs truncate">{o.title}</td>
                  <td className="px-4 py-3 text-steel-400">{o.credenciados?.razao_social ?? '—'}</td>
                  <td className="px-4 py-3">{renderStatusBadge(o)}</td>
                  {activeBucket === 'finalizadas' && (
                    <td className="px-4 py-3 text-steel-400 text-xs">{formatDate(o.finished_at)}</td>
                  )}
                  {activeBucket === 'faturadas' && (
                    <>
                      <td className="px-4 py-3 text-steel-400 text-xs">
                        {o.invoice_number ? (
                          <span className="inline-flex items-center gap-1">
                            <FileText size={12} /> {o.invoice_number}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="px-4 py-3 text-steel-400 text-xs">
                        {formatDate(o.invoiced_at ?? o.invoice_submitted_at)}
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
