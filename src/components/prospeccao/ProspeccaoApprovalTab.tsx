import { useCallback, useEffect, useState } from 'react';
import { CheckCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ProspeccaoLead } from '../../types';
import { toast } from '../../lib/toast';
import ResponsiveListTable from '../ui/ResponsiveListTable';
import FleetMobileCard from '../ui/FleetMobileCard';
import { formatPhoneBr } from '../../lib/prospeccao';

export default function ProspeccaoApprovalTab() {
  const [leads, setLeads] = useState<ProspeccaoLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [promoting, setPromoting] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('prospeccao_leads')
      .select('*')
      .eq('is_sandbox', false)
      .eq('status', 'pronto_cadastro')
      .order('updated_at', { ascending: false });
    if (error) toast.error(error.message);
    setLeads((data ?? []) as ProspeccaoLead[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function promote(lead: ProspeccaoLead) {
    setPromoting(lead.id);
    const { data, error } = await supabase.rpc('promote_lead_to_credenciado', {
      p_lead_id: lead.id,
      p_type: 'prestador',
    });
    setPromoting(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Lead promovido a credenciado. Anexe documentos e crie o login em Credenciados / Usuários.');
    await load();
    return data;
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-muted">
        A IA e o próprio lead só chegam até aqui. A liberação oficial continua com você.
      </p>
      <ResponsiveListTable
        loading={loading}
        isEmpty={leads.length === 0}
        emptyMessage="Nenhum lead aguardando avaliação."
        mobile={leads.map((lead) => (
          <FleetMobileCard
            key={lead.id}
            icon={<CheckCircle size={16} className="text-brass-500" />}
            title={lead.fantasia || 'Lead'}
            subtitle={lead.email ?? undefined}
            fields={[
              { label: 'CNPJ', value: lead.cnpj ?? '—' },
              { label: 'Cidade', value: [lead.city, lead.state].filter(Boolean).join('/') || '—' },
            ]}
            actions={(
              <button type="button" className="btn-primary" disabled={promoting === lead.id} onClick={() => void promote(lead)}>
                Liberar cadastro
              </button>
            )}
          />
        ))}
        desktop={(
          <table className="w-full min-w-[760px] text-sm table-divider">
            <thead>
              <tr className="bg-canvas border-b border-accent-gray">
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Fantasia</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">CNPJ</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Contato</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Cidade</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Ação</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead.id} className="table-row-hover">
                  <td className="px-4 py-3 text-ink">{lead.fantasia || '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-muted">{lead.cnpj || '—'}</td>
                  <td className="px-4 py-3 text-ink-muted">{lead.email || formatPhoneBr(lead.mobile || lead.phone)}</td>
                  <td className="px-4 py-3 text-ink-muted">{[lead.city, lead.state].filter(Boolean).join('/') || '—'}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" className="btn-primary gap-1" disabled={promoting === lead.id} onClick={() => void promote(lead)}>
                      <CheckCircle size={14} /> {promoting === lead.id ? 'Promovendo...' : 'Liberar cadastro'}
                    </button>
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
