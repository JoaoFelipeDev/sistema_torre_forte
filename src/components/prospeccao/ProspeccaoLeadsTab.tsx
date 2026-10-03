import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Upload } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ProspeccaoLead, ProspeccaoLeadStatus } from '../../types';
import { toast } from '../../lib/toast';
import ResponsiveListTable from '../ui/ResponsiveListTable';
import FleetMobileCard from '../ui/FleetMobileCard';
import { LEAD_STATUS_COLORS, LEAD_STATUS_LABELS, formatPhoneBr } from '../../lib/prospeccao';
import { chunkRows, parseFornecedoresWorkbook } from '../../lib/prospeccao-import';
import { BRAZIL_UFS, applyAudienceLeadFilters, fetchRegisteredLeadCities } from '../../lib/prospeccao-audience';

const PAGE_SIZE = 50;

export default function ProspeccaoLeadsTab() {
  const [leads, setLeads] = useState<ProspeccaoLead[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ProspeccaoLeadStatus | 'all'>('all');
  const [stateFilter, setStateFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('');
  const [cityOptions, setCityOptions] = useState<string[]>([]);
  const [page, setPage] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from('prospeccao_leads')
      .select('*', { count: 'exact' })
      .eq('is_sandbox', false)
      .order('created_at', { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (status !== 'all') q = q.eq('status', status);
    q = applyAudienceLeadFilters(q, {
      states: stateFilter === 'all' ? [] : [stateFilter],
      city: cityFilter.trim() || null,
    });
    const term = search.trim();
    if (term) {
      q = q.or(`fantasia.ilike.%${term}%,email.ilike.%${term}%,cnpj.ilike.%${term}%,city.ilike.%${term}%`);
    }
    const { data, count, error } = await q;
    if (error) toast.error(error.message);
    setLeads((data ?? []) as ProspeccaoLead[]);
    setTotal(count ?? 0);
    setLoading(false);
  }, [page, search, status, stateFilter, cityFilter]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (stateFilter === 'all') {
      setCityOptions([]);
      setCityFilter('');
      return;
    }
    let cancelled = false;
    void fetchRegisteredLeadCities([stateFilter]).then((rows) => {
      if (cancelled) return;
      setCityOptions(rows.map((row) => row.city));
      setCityFilter((current) => (current && !rows.some((row) => row.city === current) ? '' : current));
    }).catch(() => {
      if (!cancelled) setCityOptions([]);
    });
    return () => { cancelled = true; };
  }, [stateFilter]);

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const stats = useMemo(() => ({
    shown: leads.length,
    total,
  }), [leads.length, total]);

  async function handleImport(file: File) {
    setImporting(true);
    setImportProgress('Lendo planilha...');
    try {
      const buffer = await file.arrayBuffer();
      const rows = parseFornecedoresWorkbook(buffer);
      if (rows.length === 0) {
        toast.error('Não encontrei as colunas Fantasia / CNPJ / E-mail na planilha.');
        return;
      }
      let inserted = 0;
      let skipped = 0;
      let invalid = 0;
      const batches = chunkRows(rows, 400);
      for (let i = 0; i < batches.length; i += 1) {
        setImportProgress(`Importando lote ${i + 1} de ${batches.length}...`);
        const { data, error } = await supabase.rpc('import_prospeccao_leads', { p_rows: batches[i] });
        if (error) throw error;
        const result = data as { inserted?: number; skipped?: number; invalid?: number };
        inserted += result.inserted ?? 0;
        skipped += result.skipped ?? 0;
        invalid += result.invalid ?? 0;
      }
      toast.success(`${inserted} novos · ${skipped} já existiam · ${invalid} inválidos`);
      setPage(0);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha ao importar a planilha.');
    } finally {
      setImporting(false);
      setImportProgress('');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input
            className="form-input pl-9"
            placeholder="Buscar por fantasia, e-mail, CNPJ ou cidade"
            value={search}
            onChange={(e) => { setPage(0); setSearch(e.target.value); }}
          />
        </div>
        <select
          className="form-select w-auto"
          value={status}
          onChange={(e) => { setPage(0); setStatus(e.target.value as ProspeccaoLeadStatus | 'all'); }}
        >
          <option value="all">Todos os status</option>
          {Object.entries(LEAD_STATUS_LABELS).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
        <select
          className="form-select w-auto"
          value={stateFilter}
          onChange={(e) => { setPage(0); setStateFilter(e.target.value); }}
        >
          <option value="all">Todas as UFs</option>
          {BRAZIL_UFS.map((uf) => (
            <option key={uf} value={uf}>{uf}</option>
          ))}
        </select>
        <select
          className="form-select w-auto"
          value={cityFilter}
          disabled={stateFilter === 'all'}
          onChange={(e) => { setPage(0); setCityFilter(e.target.value); }}
        >
          <option value="">{stateFilter === 'all' ? 'Selecione uma UF' : 'Todas as cidades'}</option>
          {cityOptions.map((city) => (
            <option key={city} value={city}>{city}</option>
          ))}
        </select>
        <label className="btn-secondary gap-2 cursor-pointer" data-testid="prospeccao-import">
          <Upload size={16} />
          {importing ? 'Importando...' : 'Importar planilha'}
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            data-testid="prospeccao-import-input"
            disabled={importing}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImport(file);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      <p className="text-xs text-ink-muted">
        {stats.total} leads · mostrando {stats.shown}
        {importProgress && <span className="ml-2 text-brass-500">{importProgress}</span>}
      </p>

      <ResponsiveListTable
        loading={loading}
        isEmpty={leads.length === 0}
        emptyMessage="Nenhum lead ainda. Importe o relatório de fornecedores para começar."
        mobile={leads.map((lead) => (
          <FleetMobileCard
            key={lead.id}
            icon={<span className="text-xs text-steel-400">{lead.city ?? '—'}</span>}
            title={lead.fantasia || lead.email || 'Sem nome'}
            subtitle={lead.email ?? undefined}
            badge={<span className={`badge ${LEAD_STATUS_COLORS[lead.status]}`}>{LEAD_STATUS_LABELS[lead.status]}</span>}
            fields={[
              { label: 'CNPJ', value: lead.cnpj ?? '—' },
              { label: 'Celular', value: formatPhoneBr(lead.mobile || lead.phone) },
            ]}
          />
        ))}
        desktop={(
          <table className="w-full min-w-[880px] text-sm table-divider">
            <thead>
              <tr className="bg-canvas border-b border-accent-gray">
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Fantasia</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Cidade</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">E-mail</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Celular</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">CNPJ</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Status</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead.id} className="table-row-hover">
                  <td className="px-4 py-3 text-ink max-w-xs truncate">{lead.fantasia || '—'}</td>
                  <td className="px-4 py-3 text-ink-muted">{[lead.city, lead.state].filter(Boolean).join('/') || '—'}</td>
                  <td className="px-4 py-3 text-ink-muted">{lead.email || '—'}</td>
                  <td className="px-4 py-3 text-ink-muted">{formatPhoneBr(lead.mobile || lead.phone)}</td>
                  <td className="px-4 py-3 text-ink-muted font-mono text-xs">{lead.cnpj || '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`badge ${LEAD_STATUS_COLORS[lead.status]}`}>{LEAD_STATUS_LABELS[lead.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      />

      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <button type="button" className="btn-secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Anterior
          </button>
          <span className="text-ink-muted">{page + 1} / {pages}</span>
          <button type="button" className="btn-secondary" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
            Próxima
          </button>
        </div>
      )}
    </div>
  );
}
