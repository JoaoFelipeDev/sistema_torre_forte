import { useCallback, useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { ProspeccaoLead, ProspeccaoMessage } from '../../types';
import { toast } from '../../lib/toast';
import { LEAD_STATUS_COLORS, LEAD_STATUS_LABELS } from '../../lib/prospeccao';

interface Props {
  initialLeadId?: string | null;
}

export default function ProspeccaoInboxTab({ initialLeadId }: Props) {
  const { user } = useAuth();
  const [leads, setLeads] = useState<ProspeccaoLead[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialLeadId ?? null);
  const [messages, setMessages] = useState<ProspeccaoMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('prospeccao_leads')
      .select('*')
      .eq('is_sandbox', false)
      .in('status', ['contatado', 'em_conversa', 'interessado', 'pronto_cadastro', 'recusou'])
      .order('updated_at', { ascending: false })
      .limit(200);
    let rows = (data ?? []) as ProspeccaoLead[];
    if (initialLeadId && !rows.some((lead) => lead.id === initialLeadId)) {
      const { data: focused } = await supabase.from('prospeccao_leads').select('*').eq('id', initialLeadId).maybeSingle();
      if (focused) rows = [focused as ProspeccaoLead, ...rows];
    }
    setLeads(rows);
    setLoading(false);
  }, [initialLeadId]);

  const loadMessages = useCallback(async (leadId: string) => {
    const { data } = await supabase
      .from('prospeccao_messages')
      .select('*')
      .eq('lead_id', leadId)
      .order('created_at', { ascending: true });
    setMessages((data ?? []) as ProspeccaoMessage[]);
  }, []);

  useEffect(() => { void loadLeads(); }, [loadLeads]);

  useEffect(() => {
    if (initialLeadId) setSelectedId(initialLeadId);
  }, [initialLeadId]);

  useEffect(() => {
    if (selectedId) void loadMessages(selectedId);
  }, [selectedId, loadMessages]);

  const selected = leads.find((l) => l.id === selectedId) ?? null;

  async function sendManual() {
    if (!selected || !draft.trim()) return;
    setSending(true);
    const lastChannel = messages[messages.length - 1]?.channel;
    const channel = lastChannel ?? (selected.mobile || selected.phone ? 'whatsapp' : 'email');
    const { error } = await supabase.from('prospeccao_messages').insert({
      lead_id: selected.id,
      channel,
      direction: 'outbound',
      body: draft.trim(),
      generated_by: 'gestor',
      created_by: user?.id ?? null,
    });
    if (error) {
      setSending(false);
      toast.error(error.message);
      return;
    }
    const { error: fnErr } = await supabase.functions.invoke('prospeccao-dispatch', {
      body: {
        lead_id: selected.id,
        channel,
        body: draft.trim(),
        generated_by: 'gestor',
        kind: 'reply',
      },
    });
    setSending(false);
    if (fnErr) toast.error('Mensagem salva. O envio pelo canal falhou — confira Z-API/Resend.');
    else toast.success('Mensagem enviada.');
    setDraft('');
    await loadMessages(selected.id);
  }

  async function toggleTakeover(enableHuman: boolean) {
    if (!selected) return;
    const { error } = await supabase
      .from('prospeccao_leads')
      .update({
        ai_enabled: !enableHuman,
        taken_over_at: enableHuman ? new Date().toISOString() : null,
        taken_over_by: enableHuman ? user?.id ?? null : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', selected.id);
    if (error) { toast.error(error.message); return; }
    toast.success(enableHuman ? 'Você assumiu a conversa. A IA parou neste lead.' : 'IA reativada neste lead.');
    await loadLeads();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[520px]">
      <div className="lg:col-span-4 card overflow-hidden !p-0">
        <div className="px-4 py-3 border-b border-accent-gray text-sm font-semibold text-ink">Conversas</div>
        {loading ? (
          <p className="p-4 text-sm text-ink-muted">Carregando...</p>
        ) : leads.length === 0 ? (
          <p className="p-4 text-sm text-ink-muted">Nenhuma conversa ainda. Dispare uma campanha para abrir fios.</p>
        ) : (
          <div className="divide-y divide-accent-gray max-h-[560px] overflow-auto">
            {leads.map((lead) => (
              <button
                key={lead.id}
                type="button"
                onClick={() => setSelectedId(lead.id)}
                className={`w-full text-left px-4 py-3 ${selectedId === lead.id ? 'bg-brass-500/10' : 'hover:bg-canvas'}`}
              >
                <p className="font-medium text-ink truncate">{lead.fantasia || lead.email || 'Lead'}</p>
                <p className="text-xs text-ink-muted mt-0.5">{LEAD_STATUS_LABELS[lead.status]}</p>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="lg:col-span-8 card flex flex-col !p-0 min-h-[520px]">
        {!selected ? (
          <p className="p-6 text-sm text-ink-muted">Selecione um lead para ver o histórico.</p>
        ) : (
          <>
            <div className="px-4 py-3 border-b border-accent-gray flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-ink">{selected.fantasia || selected.email}</p>
                <span className={`badge ${LEAD_STATUS_COLORS[selected.status]}`}>{LEAD_STATUS_LABELS[selected.status]}</span>
              </div>
              <button type="button" className="btn-secondary text-xs" onClick={() => void toggleTakeover(selected.ai_enabled)}>
                {selected.ai_enabled ? 'Assumir conversa' : 'Devolver para a IA'}
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 space-y-3">
              {messages.length === 0 && <p className="text-sm text-ink-muted">Sem mensagens neste lead.</p>}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap ${
                    m.direction === 'outbound'
                      ? 'ml-auto bg-brass-500/15 text-ink'
                      : 'bg-canvas text-ink'
                  }`}
                >
                  <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-1">
                    {m.direction === 'outbound' ? `Torre Forte · ${m.generated_by}` : 'Lead'} · {m.channel}
                  </p>
                  {m.body}
                </div>
              ))}
            </div>
            <div className="p-3 border-t border-accent-gray flex gap-2">
              <textarea
                className="form-input min-h-[72px]"
                placeholder="Escrever como gestor..."
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="button" className="btn-primary self-end gap-1" disabled={sending} onClick={() => void sendManual()}>
                <Send size={16} /> Enviar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
