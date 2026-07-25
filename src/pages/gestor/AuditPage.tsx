import { useEffect, useState } from 'react';
import { Download, Loader2, Search, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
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
    INSERT: 'bg-emerald-50 text-emerald-700',
    UPDATE: 'bg-blue-50 text-blue-700',
    DELETE: 'bg-red-50 text-red-700',
    APPROVE: 'bg-green-100 text-green-800',
    REJECT: 'bg-red-100 text-red-800',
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
          <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center">
            <ShieldCheck size={20} className="text-slate-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Auditoria</h1>
            <p className="text-gray-500 text-sm mt-0.5">Registro de todas as ações realizadas no sistema</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400">{total} registros no total</span>
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
        </div>
      </div>

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Filtrar por ação, tabela ou perfil..." />
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-blue-600" /></div>
        ) : (
          <>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Data/Hora</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Ação</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Tabela</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Perfil</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Registro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.length === 0 ? (
                  <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-400">Nenhum log de auditoria encontrado.</td></tr>
                ) : (
                  filtered.map((log) => (
                    <tr key={log.id} className="table-row-hover">
                      <td className="px-5 py-3 text-xs text-gray-500 font-mono">{formatDatetime(log.created_at ?? '')}</td>
                      <td className="px-5 py-3">
                        <span className={`badge ${ACTION_COLORS[log.action] ?? 'bg-gray-100 text-gray-600'}`}>{log.action}</span>
                      </td>
                      <td className="px-5 py-3 text-gray-700 font-mono text-xs">{log.table_name}</td>
                      <td className="px-5 py-3 text-gray-600 capitalize">{log.user_role ?? '-'}</td>
                      <td className="px-5 py-3 text-gray-500 font-mono text-xs truncate max-w-xs">{log.record_id ?? '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-between">
                <span className="text-xs text-gray-500">Página {page + 1} de {totalPages}</span>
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
