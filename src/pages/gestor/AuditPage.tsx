import { Fragment, useEffect, useState } from 'react';
import { ChevronDown, Download, Loader2, Search, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { summarizeAuditChanges } from '../../lib/audit';
import { formatDatetime } from '../../lib/utils';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';

interface AuditLog {
  id: string;
  user_id?: string | null;
  user_role?: string | null;
  action: string;
  table_name: string;
  record_id?: string | null;
  old_data?: Record<string, unknown> | null;
  new_data?: Record<string, unknown> | null;
  ip_address?: string | null;
  created_at?: string | null;
}

const PAGE_SIZE = 50;

export default function AuditPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => { loadLogs(page); }, [page]);

  async function loadLogs(p: number) {
    setLoading(true);
    const from = p * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    const { data, count } = await supabase
      .from('audit_logs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);
    setLogs(data ?? []);
    setTotal(count ?? 0);
    setLoading(false);
  }

  const filtered = logs.filter(
    (l) =>
      l.action.toLowerCase().includes(search.toLowerCase()) ||
      l.table_name.toLowerCase().includes(search.toLowerCase()) ||
      (l.user_role ?? '').toLowerCase().includes(search.toLowerCase())
  );

  const ACTION_COLORS: Record<string, string> = {
    INSERT: 'bg-emerald-500/15 text-emerald-400',
    UPDATE: 'bg-chart-5/10 text-brass-500',
    DELETE: 'bg-signal-red-600/10 text-red-400',
    APPROVE: 'bg-emerald-500/15 text-emerald-400',
    REJECT: 'bg-signal-red-600/10 text-red-400',
  };

  const exportColumns: ExportColumn[] = [
    { key: 'data', label: 'Data/Hora' },
    { key: 'action', label: 'Ação' },
    { key: 'tabela', label: 'Tabela' },
    { key: 'perfil', label: 'Perfil' },
    { key: 'registro', label: 'Registro' },
  ];

  const exportRows = filtered.map((l) => ({
    data: formatDatetime(l.created_at ?? ''),
    action: l.action,
    tabela: l.table_name,
    perfil: l.user_role ?? '-',
    registro: l.record_id ?? '-',
  }));

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-navy-800 rounded-xl flex items-center justify-center">
            <ShieldCheck size={20} className="text-steel-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-fog-100">Auditoria</h1>
            <p className="text-steel-400 text-sm mt-0.5">Registro de todas as ações realizadas no sistema</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-steel-500">{total} registros no total</span>
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
        </div>
      </div>

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Filtrar por ação, tabela ou perfil..." />
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-brass-500" /></div>
        ) : (
          <>
            <table className="w-full text-sm table-divider">
              <thead>
                <tr className="bg-navy-800/50 border-b border-steel-600/20">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Data/Hora</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Ação</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Tabela</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Perfil</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Registro</th>
                  <th className="w-10 px-3 py-3" />
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={6} className="px-5 py-10 text-center text-steel-500">Nenhum log de auditoria encontrado.</td></tr>
                ) : (
                  filtered.map((log) => {
                    const changes = summarizeAuditChanges(log.action, log.old_data, log.new_data);
                    const isOpen = expandedId === log.id;
                    return (
                      <Fragment key={log.id}>
                        <tr
                          className="table-row-hover cursor-pointer"
                          onClick={() => setExpandedId(isOpen ? null : log.id)}
                        >
                          <td className="px-5 py-3 text-xs text-steel-400 font-mono">{formatDatetime(log.created_at ?? '')}</td>
                          <td className="px-5 py-3">
                            <span className={`badge ${ACTION_COLORS[log.action] ?? 'bg-navy-800 text-steel-400'}`}>{log.action}</span>
                          </td>
                          <td className="px-5 py-3 text-fog-200 font-mono text-xs">{log.table_name}</td>
                          <td className="px-5 py-3 text-steel-400 capitalize">{log.user_role ?? '-'}</td>
                          <td className="px-5 py-3 text-steel-400 font-mono text-xs truncate max-w-xs">{log.record_id ?? '-'}</td>
                          <td className="px-3 py-3 text-steel-500">
                            <ChevronDown size={16} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-navy-900/40">
                            <td colSpan={6} className="px-5 py-4">
                              {changes.length === 0 ? (
                                <p className="text-xs text-steel-500">Sem detalhes adicionais para este evento.</p>
                              ) : (
                                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                  {changes.map((c) => (
                                    <div
                                      key={c.field}
                                      className={`rounded-lg border px-3 py-2 text-xs ${
                                        c.financial
                                          ? 'border-brass-500/30 bg-brass-500/5'
                                          : 'border-steel-600/20 bg-navy-800/50'
                                      }`}
                                    >
                                      <p className="font-medium text-steel-300 mb-1">{c.label}</p>
                                      {log.action === 'INSERT' ? (
                                        <p className="text-fog-200">{c.to}</p>
                                      ) : (
                                        <p className="text-steel-400">
                                          <span className="line-through opacity-70">{c.from}</span>
                                          <span className="mx-1.5 text-steel-600">→</span>
                                          <span className="text-fog-200">{c.to}</span>
                                        </p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div className="px-5 py-3 border-t border-steel-600/20 flex items-center justify-between">
                <span className="text-xs text-steel-400">Página {page + 1} de {totalPages}</span>
                <div className="flex gap-2">
                  <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40">Anterior</button>
                  <button disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)} className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40">Próxima</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Relatório de Auditoria"
        subtitle="FleetManager - Gestão de Frotas"
        columns={exportColumns}
        rows={exportRows}
        filters={search ? { Busca: search } : {}}
        filename="auditoria"
      />
    </div>
  );
}
