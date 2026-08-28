import { Fragment, useEffect, useMemo, useState } from 'react';
import { ChevronDown, Download, Loader2, Search, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  AUDIT_ACTION_COLORS,
  auditActionLabel,
  auditRecordLabel,
  auditRoleLabel,
  auditTableLabel,
  summarizeAuditChanges,
} from '../../lib/audit';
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((l) => {
      const action = auditActionLabel(l.action).toLowerCase();
      const area = auditTableLabel(l.table_name).toLowerCase();
      const role = auditRoleLabel(l.user_role).toLowerCase();
      const ref = auditRecordLabel(l.table_name, l.record_id, l.old_data, l.new_data).toLowerCase();
      return (
        action.includes(q)
        || area.includes(q)
        || role.includes(q)
        || ref.includes(q)
        || l.action.toLowerCase().includes(q)
        || l.table_name.toLowerCase().includes(q)
        || (l.user_role ?? '').toLowerCase().includes(q)
      );
    });
  }, [logs, search]);

  const exportColumns: ExportColumn[] = [
    { key: 'data', label: 'Data/Hora' },
    { key: 'action', label: 'Ação' },
    { key: 'area', label: 'Área' },
    { key: 'perfil', label: 'Perfil' },
    { key: 'referencia', label: 'Referência' },
  ];

  const exportRows = filtered.map((l) => ({
    data: formatDatetime(l.created_at ?? ''),
    action: auditActionLabel(l.action),
    area: auditTableLabel(l.table_name),
    perfil: auditRoleLabel(l.user_role),
    referencia: auditRecordLabel(l.table_name, l.record_id, l.old_data, l.new_data),
  }));

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-brass-500/15 rounded-xl flex items-center justify-center border border-brass-500/25">
            <ShieldCheck size={20} className="text-brass-500" />
          </div>
          <div>
            <h1 className="page-title">Auditoria</h1>
            <p className="page-subtitle">Histórico das ações feitas no sistema — em linguagem clara</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-steel-500">{total.toLocaleString('pt-BR')} registros no total</span>
          <button type="button" onClick={() => setExportOpen(true)} className="btn-secondary">
            <Download size={16} /> Exportar
          </button>
        </div>
      </div>

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-input pl-9"
            placeholder="Buscar por ação, área, perfil ou referência (ex.: OS-1095)..."
          />
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-brass-500" />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-divider min-w-[860px]">
                <thead>
                  <tr className="bg-navy-800/50 border-b border-steel-600/20">
                    <th className="text-left px-5 py-3 text-xs font-semibold text-steel-500 uppercase whitespace-nowrap">Data/Hora</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-steel-500 uppercase">Ação</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-steel-500 uppercase">Área</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-steel-500 uppercase">Perfil</th>
                    <th className="text-left px-5 py-3 text-xs font-semibold text-steel-500 uppercase">Referência</th>
                    <th className="w-10 px-3 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-steel-500">
                        Nenhum registro encontrado.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((log) => {
                      const changes = summarizeAuditChanges(log.action, log.old_data, log.new_data);
                      const isOpen = expandedId === log.id;
                      const ref = auditRecordLabel(log.table_name, log.record_id, log.old_data, log.new_data);
                      const actionCls = AUDIT_ACTION_COLORS[log.action] ?? 'bg-accent-gray/40 text-ink border border-accent-gray';
                      return (
                        <Fragment key={log.id}>
                          <tr
                            className="table-row-hover cursor-pointer"
                            onClick={() => setExpandedId(isOpen ? null : log.id)}
                          >
                            <td className="px-5 py-3 text-xs text-ink-muted whitespace-nowrap">
                              {formatDatetime(log.created_at ?? '')}
                            </td>
                            <td className="px-5 py-3">
                              <span className={`badge ${actionCls}`}>{auditActionLabel(log.action)}</span>
                            </td>
                            <td className="px-5 py-3 text-ink">{auditTableLabel(log.table_name)}</td>
                            <td className="px-5 py-3 text-ink-muted">{auditRoleLabel(log.user_role)}</td>
                            <td className="px-5 py-3 text-ink font-medium max-w-sm">
                              <span className="block truncate" title={ref}>{ref}</span>
                            </td>
                            <td className="px-3 py-3 text-steel-500">
                              <ChevronDown size={16} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                            </td>
                          </tr>
                          {isOpen && (
                            <tr className="bg-canvas/80">
                              <td colSpan={6} className="px-5 py-4">
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-steel-500 mb-3">
                                  <span>Área técnica: <span className="font-mono text-ink-muted">{log.table_name}</span></span>
                                  {log.record_id && (
                                    <span>ID: <span className="font-mono text-ink-muted">{log.record_id}</span></span>
                                  )}
                                </div>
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
                                            : 'border-accent-gray bg-paper'
                                        }`}
                                      >
                                        <p className="font-medium text-ink mb-1">{c.label}</p>
                                        {log.action === 'INSERT' ? (
                                          <p className="text-ink-muted">{c.to}</p>
                                        ) : (
                                          <p className="text-ink-muted">
                                            <span className="line-through opacity-60">{c.from}</span>
                                            <span className="mx-1.5 text-steel-500">→</span>
                                            <span className="text-ink font-medium">{c.to}</span>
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
            </div>
            {totalPages > 1 && (
              <div className="px-5 py-3 border-t border-accent-gray flex items-center justify-between">
                <span className="text-xs text-steel-500">Página {page + 1} de {totalPages}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page === 0}
                    onClick={() => setPage((p) => p - 1)}
                    className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages - 1}
                    onClick={() => setPage((p) => p + 1)}
                    className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40"
                  >
                    Próxima
                  </button>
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
        subtitle="Torre Forte — Gestão de Frotas"
        columns={exportColumns}
        rows={exportRows}
        filters={search ? { Busca: search } : {}}
        filename="auditoria"
      />
    </div>
  );
}
