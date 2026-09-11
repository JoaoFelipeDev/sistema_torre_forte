import { useCallback, useEffect, useState } from 'react';
import { FlaskConical, Send } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ProspeccaoLead, ProspeccaoMessage } from '../../types';
import { toast } from '../../lib/toast';
import { LEAD_STATUS_COLORS, LEAD_STATUS_LABELS } from '../../lib/prospeccao';
import { replySandbox, startSandbox, stopSandbox, validateSandboxStart } from '../../lib/prospeccao-sandbox';

export default function ProspeccaoSandboxTab() {
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [fantasia, setFantasia] = useState('Oficina Sandbox');
  const [city, setCity] = useState('São Paulo');
  const [useEmail, setUseEmail] = useState(true);
  const [useWhatsapp, setUseWhatsapp] = useState(true);
  const [starting, setStarting] = useState(false);
  const [replying, setReplying] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [draft, setDraft] = useState('');
  const [lead, setLead] = useState<ProspeccaoLead | null>(null);
  const [sessions, setSessions] = useState<ProspeccaoLead[]>([]);
  const [messages, setMessages] = useState<ProspeccaoMessage[]>([]);

  const loadSessions = useCallback(async () => {
    const { data } = await supabase
      .from('prospeccao_leads')
      .select('*')
      .eq('is_sandbox', true)
      .order('updated_at', { ascending: false })
      .limit(12);
    setSessions((data ?? []) as ProspeccaoLead[]);
  }, []);

  const loadLead = useCallback(async (id: string) => {
    const { data } = await supabase.from('prospeccao_leads').select('*').eq('id', id).maybeSingle();
    if (data) setLead(data as ProspeccaoLead);
  }, []);

  const loadMessages = useCallback(async (leadId: string) => {
    const { data } = await supabase
      .from('prospeccao_messages')
      .select('*')
      .eq('lead_id', leadId)
      .order('created_at', { ascending: true });
    setMessages((data ?? []) as ProspeccaoMessage[]);
  }, []);

  useEffect(() => { void loadSessions(); }, [loadSessions]);

  useEffect(() => {
    if (!lead?.id) return;
    void loadMessages(lead.id);
    const timer = window.setInterval(() => {
      void loadMessages(lead.id);
      void loadLead(lead.id);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [lead?.id, loadLead, loadMessages]);

  async function startTest() {
    const channels = [
      ...(useEmail ? ['email' as const] : []),
      ...(useWhatsapp ? ['whatsapp' as const] : []),
    ];
    const invalid = validateSandboxStart({
      channels,
      email: email.trim(),
      mobile: mobile.trim(),
      fantasia: fantasia.trim(),
      city: city.trim(),
    });
    if (invalid) {
      toast.error(invalid);
      return;
    }
    setStarting(true);
    const payload = await startSandbox({
      channels,
      email: email.trim(),
      mobile: mobile.trim(),
      fantasia: fantasia.trim(),
      city: city.trim(),
    });
    setStarting(false);
    if (payload.error) {
      toast.error(payload.error);
      return;
    }
    if (payload.errors?.length) toast.error(payload.errors.join(' '));
    else toast.success(`Teste iniciado (${(payload.sent ?? []).join(' e ')}).`);
    if (payload.lead_id) {
      await loadLead(payload.lead_id);
      await loadMessages(payload.lead_id);
    }
    await loadSessions();
  }

  async function replyAsLead() {
    if (!lead || !draft.trim()) return;
    const channel = messages[messages.length - 1]?.channel
      ?? (lead.mobile ? 'whatsapp' : 'email');
    setReplying(true);
    const payload = await replySandbox(lead.id, draft.trim(), channel, lead.mobile || lead.phone, lead.email);
    setReplying(false);
    if (payload.error) {
      toast.error(payload.error);
      return;
    }
    if (payload.warning) toast.error(payload.warning);
    setDraft('');
    await loadLead(lead.id);
    await loadMessages(lead.id);
  }

  async function stopTest() {
    if (!lead) return;
    setStopping(true);
    const payload = await stopSandbox(lead.id);
    setStopping(false);
    if (payload.error) {
      toast.error(payload.error);
      return;
    }
    toast.success('Sandbox encerrado. Esse número/e-mail não intercepta mais o webhook.');
    setLead(null);
    setMessages([]);
    await loadSessions();
  }

  const reachedCadastro = lead?.status === 'pronto_cadastro';

  return (
    <div className="space-y-4" data-testid="prospeccao-sandbox">
      <div className="card p-4 space-y-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 text-brass-500">
            <FlaskConical size={18} />
          </div>
          <div>
            <h3 className="font-semibold text-ink">Sandbox de conversa</h3>
            <p className="text-sm text-ink-muted mt-1">
              Use o seu e-mail e/ou WhatsApp. A primeira mensagem chega aí e a IA segue o mesmo prompt
              da operação. O lead de teste não entra na base, nas campanhas nem na fila de aprovação.
            </p>
            <p className="text-xs text-ink-muted mt-2">
              WhatsApp: responda no celular (o webhook do worker já está no ar) ou escreva aqui como o
              credenciado. E-mail: você recebe a mensagem, mas a conversa continua neste painel — o
              Resend não devolve respostas automaticamente. Para chegar em “Pronto p/ cadastro”,
              demonstre interesse e envie um CNPJ (pode ser fictício).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            className="form-input"
            placeholder="Fantasia da oficina de teste"
            value={fantasia}
            onChange={(e) => setFantasia(e.target.value)}
          />
          <input
            className="form-input"
            placeholder="Cidade"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
          <label className="text-sm text-ink space-y-1">
            <span className="flex items-center gap-2">
              <input type="checkbox" checked={useEmail} data-testid="prospeccao-sandbox-use-email" onChange={(e) => setUseEmail(e.target.checked)} />
              E-mail que vai receber o teste
            </span>
            <input
              className="form-input"
              type="email"
              placeholder="voce@empresa.com"
              value={email}
              data-testid="prospeccao-sandbox-email"
              onChange={(e) => setEmail(e.target.value)}
              disabled={!useEmail}
            />
          </label>
          <label className="text-sm text-ink space-y-1">
            <span className="flex items-center gap-2">
              <input type="checkbox" checked={useWhatsapp} data-testid="prospeccao-sandbox-use-whatsapp" onChange={(e) => setUseWhatsapp(e.target.checked)} />
              WhatsApp que vai receber o teste
            </span>
            <input
              className="form-input"
              placeholder="(11) 99999-0000"
              value={mobile}
              data-testid="prospeccao-sandbox-mobile"
              onChange={(e) => setMobile(e.target.value)}
              disabled={!useWhatsapp}
            />
          </label>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="btn-primary"
            data-testid="prospeccao-sandbox-start"
            disabled={starting}
            onClick={() => void startTest()}
          >
            {starting ? 'Enviando...' : 'Iniciar teste'}
          </button>
        </div>
      </div>

      {sessions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {sessions.map((session) => (
            <button
              key={session.id}
              type="button"
              onClick={() => { setLead(session); void loadMessages(session.id); }}
              className={`rounded-xl border px-3 py-1.5 text-xs ${
                lead?.id === session.id
                  ? 'border-brass-500 bg-brass-500/10 text-brass-500'
                  : 'border-accent-gray text-ink-muted hover:border-brass-500/40'
              }`}
            >
              {session.fantasia || 'Sandbox'} · {LEAD_STATUS_LABELS[session.status]}
            </button>
          ))}
        </div>
      )}

      {lead && (
        <div className="card flex flex-col !p-0 min-h-[480px]" data-testid="prospeccao-sandbox-thread">
          <div className="px-4 py-3 border-b border-accent-gray flex items-center justify-between gap-3 flex-wrap">
            <div>
              <p className="font-semibold text-ink">{lead.fantasia}</p>
              <div className="flex items-center gap-2 mt-1">
                <span className={`badge ${LEAD_STATUS_COLORS[lead.status]}`}>{LEAD_STATUS_LABELS[lead.status]}</span>
                <span className="badge bg-brass-500/15 text-brass-500">Sandbox</span>
              </div>
            </div>
            <button type="button" className="btn-secondary text-xs" data-testid="prospeccao-sandbox-stop" disabled={stopping} onClick={() => void stopTest()}>
              {stopping ? 'Encerrando...' : 'Encerrar teste'}
            </button>
          </div>

          {reachedCadastro && (
            <div className="mx-4 mt-4 rounded-xl border border-brass-500/40 bg-brass-500/10 px-3 py-2 text-sm text-ink">
              O teste chegou ao contato de cadastro. Na operação real este lead iria para a Fila de aprovação.
              Leads de sandbox não são promovidos a credenciado.
            </div>
          )}

          <div className="flex-1 overflow-auto p-4 space-y-3">
            {messages.length === 0 && <p className="text-sm text-ink-muted">Sem mensagens ainda.</p>}
            {messages.map((m) => (
              <div
                key={m.id}
                className={`max-w-[85%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap ${
                  m.direction === 'outbound' ? 'ml-auto bg-brass-500/15 text-ink' : 'bg-canvas text-ink'
                }`}
              >
                <p className="text-[10px] uppercase tracking-wide text-ink-muted mb-1">
                  {m.direction === 'outbound' ? `Torre Forte · ${m.generated_by}` : 'Credenciado (teste)'} · {m.channel}
                </p>
                {m.body}
              </div>
            ))}
          </div>

          <div className="p-3 border-t border-accent-gray space-y-2">
            <p className="text-xs text-ink-muted">Escreva como o credenciado prospectado. A IA responde e também envia no canal.</p>
            <div className="flex gap-2">
              <textarea
                className="form-input min-h-[72px]"
                placeholder="Ex.: Tenho interesse. Meu CNPJ é 12.345.678/0001-90"
                value={draft}
                data-testid="prospeccao-sandbox-draft"
                onChange={(e) => setDraft(e.target.value)}
                disabled={!lead.ai_enabled}
              />
              <button
                type="button"
                className="btn-primary self-end gap-1"
                data-testid="prospeccao-sandbox-reply"
                disabled={replying || !lead.ai_enabled}
                onClick={() => void replyAsLead()}
              >
                <Send size={16} /> {replying ? 'IA...' : 'Responder'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
