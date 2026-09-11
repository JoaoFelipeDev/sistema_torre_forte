import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { ProspeccaoSettings } from '../../types';
import { toast } from '../../lib/toast';

export default function ProspeccaoSettingsPanel() {
  const { user } = useAuth();
  const [form, setForm] = useState<Partial<ProspeccaoSettings>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data, error } = await supabase.from('prospeccao_settings').select('*').limit(1).maybeSingle();
      if (error) toast.error(error.message);
      setForm((data as ProspeccaoSettings) ?? {});
      setLoading(false);
    })();
  }, []);

  async function save() {
    if (!form.id) {
      toast.error('Configuração ainda não existe no banco. Aplique a migration de prospecção.');
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from('prospeccao_settings')
      .update({
        zapi_instance_id: form.zapi_instance_id || null,
        zapi_token: form.zapi_token || null,
        zapi_client_token: form.zapi_client_token || null,
        email_from: form.email_from || 'Torre Forte <noreply@torreforte.com.br>',
        email_reply_to: form.email_reply_to || null,
        resend_api_key: form.resend_api_key || null,
        anthropic_api_key: form.anthropic_api_key || null,
        ai_prompt: form.ai_prompt,
        daily_email_limit: form.daily_email_limit,
        daily_whatsapp_limit: form.daily_whatsapp_limit,
        delay_min_seconds: form.delay_min_seconds,
        delay_max_seconds: form.delay_max_seconds,
        updated_at: new Date().toISOString(),
      })
      .eq('id', form.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success('Configurações salvas.');
  }

  async function acceptLgpd() {
    if (!form.id) return;
    const { error } = await supabase
      .from('prospeccao_settings')
      .update({
        lgpd_accepted_at: new Date().toISOString(),
        lgpd_accepted_by: user?.id ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', form.id);
    if (error) { toast.error(error.message); return; }
    setForm((cur) => ({ ...cur, lgpd_accepted_at: new Date().toISOString() }));
    toast.success('Termo LGPD aceito. Campanhas liberadas.');
  }

  if (loading) return <p className="text-sm text-ink-muted">Carregando configurações...</p>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="card p-4 space-y-3">
        <h3 className="font-semibold text-ink">LGPD</h3>
        <p className="text-sm text-ink-muted">
          O gestor declara que a base foi obtida de forma lícita e que os disparos de prospecção
          respeitam opt-out. Sem este aceite, campanhas não podem ser criadas.
        </p>
        {form.lgpd_accepted_at ? (
          <p className="text-sm text-signal-green-600">Aceito em {new Date(form.lgpd_accepted_at).toLocaleString('pt-BR')}</p>
        ) : (
          <button type="button" className="btn-primary" onClick={() => void acceptLgpd()}>Aceitar e liberar disparos</button>
        )}
      </div>

      <div className="card p-4 space-y-3">
        <h3 className="font-semibold text-ink">E-mail (Resend)</h3>
        <input
          className="form-input"
          type="password"
          autoComplete="off"
          placeholder="re_..."
          value={form.resend_api_key ?? ''}
          onChange={(e) => setForm({ ...form, resend_api_key: e.target.value })}
        />
        <input className="form-input" placeholder="Remetente" value={form.email_from ?? ''} onChange={(e) => setForm({ ...form, email_from: e.target.value })} />
        <input className="form-input" placeholder="Reply-to (opcional)" value={form.email_reply_to ?? ''} onChange={(e) => setForm({ ...form, email_reply_to: e.target.value })} />
        <p className="text-xs text-ink-muted">
          Só o gestor vê esta chave. O domínio do remetente precisa estar verificado na Resend.
        </p>
      </div>

      <div className="card p-4 space-y-3">
        <h3 className="font-semibold text-ink">WhatsApp (Z-API)</h3>
        <input className="form-input" placeholder="Instance ID" value={form.zapi_instance_id ?? ''} onChange={(e) => setForm({ ...form, zapi_instance_id: e.target.value })} />
        <input className="form-input" placeholder="Token" type="password" value={form.zapi_token ?? ''} onChange={(e) => setForm({ ...form, zapi_token: e.target.value })} />
        <input className="form-input" placeholder="Client-Token (opcional)" type="password" value={form.zapi_client_token ?? ''} onChange={(e) => setForm({ ...form, zapi_client_token: e.target.value })} />
        <p className="text-xs text-ink-muted break-all">
          Webhook de resposta (Z-API): {`${import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '')}/functions/v1/prospeccao-inbound`}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm text-ink-muted">Limite WhatsApp/dia
            <input type="number" className="form-input mt-1" value={form.daily_whatsapp_limit ?? 60} onChange={(e) => setForm({ ...form, daily_whatsapp_limit: Number(e.target.value) })} />
          </label>
          <label className="text-sm text-ink-muted">Limite e-mail/dia
            <input type="number" className="form-input mt-1" value={form.daily_email_limit ?? 200} onChange={(e) => setForm({ ...form, daily_email_limit: Number(e.target.value) })} />
          </label>
          <label className="text-sm text-ink-muted">Delay mín. (s)
            <input type="number" className="form-input mt-1" value={form.delay_min_seconds ?? 45} onChange={(e) => setForm({ ...form, delay_min_seconds: Number(e.target.value) })} />
          </label>
          <label className="text-sm text-ink-muted">Delay máx. (s)
            <input type="number" className="form-input mt-1" value={form.delay_max_seconds ?? 120} onChange={(e) => setForm({ ...form, delay_max_seconds: Number(e.target.value) })} />
          </label>
        </div>
      </div>

      <div className="card p-4 space-y-3">
        <h3 className="font-semibold text-ink">IA (Claude / Anthropic)</h3>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="anthropic-api-key" className="text-sm font-medium text-ink">Chave da API</label>
          <a
            href="https://console.anthropic.com/settings/keys"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-brass-500 hover:underline"
          >
            Gerar chave no console da Anthropic
            <ExternalLink size={12} aria-hidden />
          </a>
        </div>
        <input
          id="anthropic-api-key"
          className="form-input"
          type="password"
          autoComplete="off"
          placeholder="sk-ant-..."
          value={form.anthropic_api_key ?? ''}
          onChange={(e) => setForm({ ...form, anthropic_api_key: e.target.value })}
        />
        <p className="text-xs text-ink-muted">
          Só o gestor vê esta chave. Cole a chave gerada (começa com sk-ant-) e salve.
          Sem ela, a IA não responde no inbox — o disparo da campanha continua normal.
        </p>
        <label className="text-sm font-medium text-ink">Prompt
          <textarea className="form-input min-h-48 mt-1" value={form.ai_prompt ?? ''} onChange={(e) => setForm({ ...form, ai_prompt: e.target.value })} />
        </label>
      </div>

      <button type="button" className="btn-primary" disabled={saving} onClick={() => void save()}>
        {saving ? 'Salvando...' : 'Salvar configurações'}
      </button>
    </div>
  );
}
