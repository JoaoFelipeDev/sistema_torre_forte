import { useCallback, useEffect, useState } from 'react';
import { Pause, Play, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import {
  ProspeccaoCampaign,
  ProspeccaoCampaignTarget,
  ProspeccaoChannel,
  ProspeccaoSettings,
} from '../../types';
import { toast } from '../../lib/toast';
import Modal from '../Modal';
import {
  CAMPAIGN_STATUS_LABELS,
  DEFAULT_EMAIL_BODY,
  DEFAULT_EMAIL_SUBJECT,
  DEFAULT_WHATSAPP_BODY,
  TARGET_STATUS_LABELS,
} from '../../lib/prospeccao';
import {
  BRAZIL_REGIONS,
  BRAZIL_UFS,
  applyAudienceLeadFilters,
  emptyAudienceFilter,
  fetchRegisteredLeadCities,
  formatAudienceBadge,
  sanitizeAudienceFilter,
  type AudienceFilter,
} from '../../lib/prospeccao-audience';
import ResponsiveListTable from '../ui/ResponsiveListTable';

export default function ProspeccaoCampaignsTab() {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState<ProspeccaoCampaign[]>([]);
  const [settings, setSettings] = useState<ProspeccaoSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<ProspeccaoCampaign | null>(null);
  const [targets, setTargets] = useState<ProspeccaoCampaignTarget[]>([]);
  const [queueStats, setQueueStats] = useState({ pending: 0, sent: 0, failed: 0, skipped: 0, replied: 0, sending: 0 });
  const [form, setForm] = useState({
    name: '',
    channel: 'email' as ProspeccaoChannel,
    subject: DEFAULT_EMAIL_SUBJECT,
    body: DEFAULT_EMAIL_BODY,
    daily_limit: 80,
    only_with_contact: true,
    audience: emptyAudienceFilter() as AudienceFilter,
  });
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [cityOptions, setCityOptions] = useState<Array<{ city: string; n: number }>>([]);
  const [citySearch, setCitySearch] = useState('');
  const [loadingCities, setLoadingCities] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: camps }, { data: cfg }] = await Promise.all([
      supabase.from('prospeccao_campaigns').select('*').order('created_at', { ascending: false }),
      supabase.from('prospeccao_settings').select('*').limit(1).maybeSingle(),
    ]);
    setCampaigns((camps ?? []) as ProspeccaoCampaign[]);
    setSettings((cfg as ProspeccaoSettings | null) ?? null);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function loadTargets(campaignId: string) {
    const statuses = ['pending', 'sent', 'failed', 'skipped', 'replied', 'sending'] as const;
    const [{ data }, ...counts] = await Promise.all([
      supabase
        .from('prospeccao_campaign_targets')
        .select('*, prospeccao_leads(id, fantasia, email, mobile, phone, city, state, status)')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: false })
        .limit(80),
      ...statuses.map((status) =>
        supabase
          .from('prospeccao_campaign_targets')
          .select('*', { count: 'exact', head: true })
          .eq('campaign_id', campaignId)
          .eq('status', status),
      ),
    ]);
    setTargets((data ?? []) as ProspeccaoCampaignTarget[]);
    setQueueStats({
      pending: counts[0].count ?? 0,
      sent: counts[1].count ?? 0,
      failed: counts[2].count ?? 0,
      skipped: counts[3].count ?? 0,
      replied: counts[4].count ?? 0,
      sending: counts[5].count ?? 0,
    });
  }

  useEffect(() => {
    if (!selected) return;
    void loadTargets(selected.id);
    if (selected.status !== 'running') return;
    const timer = window.setInterval(() => { void loadTargets(selected.id); }, 8000);
    return () => window.clearInterval(timer);
  }, [selected?.id, selected?.status]);

  const targetStats = queueStats;
  const audience = sanitizeAudienceFilter(form.audience);

  function eligibleLeadsQuery() {
    let query = supabase
      .from('prospeccao_leads')
      .select('id, email, mobile, phone, city, state')
      .eq('is_sandbox', false)
      .in('status', ['novo', 'contatado']);
    query = applyAudienceLeadFilters(query, audience);
    if (form.only_with_contact) {
      query = form.channel === 'email'
        ? query.not('email', 'is', null)
        : query.or('mobile.not.is.null,phone.not.is.null');
    }
    return query;
  }

  useEffect(() => {
    if (!modalOpen) return;
    let cancelled = false;
    const filter = sanitizeAudienceFilter(form.audience);
    async function loadPreview() {
      setPreviewing(true);
      let query = supabase
        .from('prospeccao_leads')
        .select('id', { count: 'exact', head: true })
        .eq('is_sandbox', false)
        .in('status', ['novo', 'contatado']);
      query = applyAudienceLeadFilters(query, filter);
      if (form.only_with_contact) {
        query = form.channel === 'email'
          ? query.not('email', 'is', null)
          : query.or('mobile.not.is.null,phone.not.is.null');
      }
      const { count, error } = await query;
      if (cancelled) return;
      if (error) {
        setPreviewCount(null);
      } else {
        setPreviewCount(count ?? 0);
      }
      setPreviewing(false);
    }
    void loadPreview();
    return () => { cancelled = true; };
  }, [modalOpen, form.channel, form.only_with_contact, audience.states.join(','), (audience.cities ?? []).join('|'), audience.city]);

  useEffect(() => {
    if (!modalOpen || audience.states.length === 0) {
      setCityOptions([]);
      return;
    }
    let cancelled = false;
    setLoadingCities(true);
    void fetchRegisteredLeadCities(audience.states)
      .then((rows) => {
        if (cancelled) return;
        setCityOptions(rows);
        setForm((current) => {
          const allowed = new Set(rows.map((row) => row.city));
          const cities = (current.audience.cities ?? []).filter((city) => allowed.has(city));
          if (cities.length !== (current.audience.cities ?? []).length) {
            return { ...current, audience: { ...current.audience, cities, city: cities[0] ?? null } };
          }
          return current;
        });
      })
      .catch(() => {
        if (!cancelled) setCityOptions([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingCities(false);
      });
    return () => { cancelled = true; };
  }, [modalOpen, audience.states.join(',')]);

  async function createCampaign() {
    if (!form.name.trim() || !form.body.trim()) {
      toast.error('Nome e mensagem são obrigatórios.');
      return;
    }
    if (!settings?.lgpd_accepted_at) {
      toast.error('Aceite o termo LGPD em Configurações antes de criar campanha.');
      return;
    }
    if (previewCount === 0) {
      toast.error('Nenhum lead elegível para este filtro. Ajuste UF/cidade ou o canal.');
      return;
    }
    setSaving(true);
    const { data: camp, error } = await supabase
      .from('prospeccao_campaigns')
      .insert({
        name: form.name.trim(),
        channel: form.channel,
        subject: form.channel === 'email' ? form.subject : null,
        body: form.body,
        daily_limit: form.daily_limit,
        audience_filter: audience,
        created_by: user?.id ?? null,
      })
      .select('*')
      .single();
    if (error || !camp) {
      setSaving(false);
      toast.error(error?.message ?? 'Não foi possível criar a campanha.');
      return;
    }

    const leadRows: { id: string; email: string | null; mobile: string | null; phone: string | null }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error: leadErr } = await eligibleLeadsQuery()
        .range(from, from + 999);
      if (leadErr) {
        setSaving(false);
        toast.error(leadErr.message);
        return;
      }
      leadRows.push(...((data ?? []) as typeof leadRows));
      if (!data || data.length < 1000) break;
    }
    const eligible = leadRows.filter((lead) => {
      if (!form.only_with_contact) return true;
      if (form.channel === 'email') return Boolean(lead.email?.trim());
      return Boolean(lead.mobile?.trim() || lead.phone?.trim());
    });
    if (eligible.length === 0) {
      setSaving(false);
      toast.error('Nenhum lead elegível para este canal.');
      return;
    }
    for (let i = 0; i < eligible.length; i += 400) {
      const slice = eligible.slice(i, i + 400).map((lead) => ({
        campaign_id: camp.id,
        lead_id: lead.id,
      }));
      const { error: tErr } = await supabase.from('prospeccao_campaign_targets').insert(slice);
      if (tErr) {
        setSaving(false);
        toast.error(tErr.message);
        return;
      }
    }
    setSaving(false);
    setModalOpen(false);
    toast.success(`Campanha criada com ${eligible.length} leads na fila.`);
    await load();
    setSelected(camp as ProspeccaoCampaign);
  }

  async function setCampaignStatus(id: string, status: ProspeccaoCampaign['status']) {
    const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
    if (status === 'running') patch.started_at = new Date().toISOString();
    if (status === 'paused') patch.paused_at = new Date().toISOString();
    if (status === 'completed' || status === 'cancelled') patch.completed_at = new Date().toISOString();
    const { error } = await supabase.from('prospeccao_campaigns').update(patch).eq('id', id);
    if (error) { toast.error(error.message); return; }
    await load();
    if (selected?.id === id) setSelected((cur) => (cur ? { ...cur, status } : cur));
  }

  async function processBatch(campaign: ProspeccaoCampaign) {
    if (campaign.status !== 'running') {
      await setCampaignStatus(campaign.id, 'running');
    }
    setProcessingId(campaign.id);
    const { data, error } = await supabase.functions.invoke('prospeccao-dispatch', {
      body: { campaign_id: campaign.id, limit: campaign.channel === 'email' ? 8 : 1 },
    });
    setProcessingId(null);
    if (error) {
      toast.error(error.message || 'Worker de disparo indisponível. Rode o prospeccao-worker ou configure a Edge Function.');
      return;
    }
    const sent = (data as { sent?: number; failed?: number })?.sent ?? 0;
    const failed = (data as { sent?: number; failed?: number })?.failed ?? 0;
    toast.success(`Lote processado: ${sent} enviados, ${failed} falhas.`);
    await loadTargets(campaign.id);
    await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          className="btn-primary gap-2"
          onClick={() => {
            setForm((current) => ({ ...current, audience: emptyAudienceFilter() }));
            setPreviewCount(null);
            setCitySearch('');
            setCityOptions([]);
            setModalOpen(true);
          }}
        >
          <Plus size={16} /> Nova campanha
        </button>
      </div>

      <ResponsiveListTable
        loading={loading}
        isEmpty={campaigns.length === 0}
        emptyMessage="Nenhuma campanha. Crie a primeira depois de importar os leads."
        mobile={campaigns.map((c) => (
          <button key={c.id} type="button" className="w-full text-left p-4 border-b border-accent-gray" onClick={() => setSelected(c)}>
            <p className="font-medium text-ink">{c.name}</p>
            <p className="text-xs text-ink-muted mt-1">{c.channel} · {CAMPAIGN_STATUS_LABELS[c.status]}</p>
            {formatAudienceBadge(c.audience_filter) && (
              <p className="text-[11px] text-ink-muted mt-0.5">{formatAudienceBadge(c.audience_filter)}</p>
            )}
          </button>
        ))}
        desktop={(
          <table className="w-full min-w-[720px] text-sm table-divider">
            <thead>
              <tr className="bg-canvas border-b border-accent-gray">
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Campanha</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Canal</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Status</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Limite/dia</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-ink-muted uppercase">Ações</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c.id} className="table-row-hover">
                  <td className="px-4 py-3">
                    <button type="button" className="text-ink font-medium hover:underline" onClick={() => setSelected(c)}>
                      {c.name}
                    </button>
                    {formatAudienceBadge(c.audience_filter) && (
                      <p className="text-[11px] text-ink-muted mt-0.5">{formatAudienceBadge(c.audience_filter)}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink-muted capitalize">{c.channel}</td>
                  <td className="px-4 py-3 text-ink-muted">{CAMPAIGN_STATUS_LABELS[c.status]}</td>
                  <td className="px-4 py-3 text-ink-muted">{c.daily_limit}</td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {c.status !== 'running' && c.status !== 'completed' && (
                      <button type="button" className="btn-secondary gap-1" onClick={() => void processBatch(c)}>
                        <Play size={14} /> {processingId === c.id ? 'Enviando...' : 'Disparar lote'}
                      </button>
                    )}
                    {c.status === 'running' && (
                      <>
                        <button type="button" className="btn-secondary gap-1" onClick={() => void processBatch(c)}>
                          <Play size={14} /> {processingId === c.id ? 'Enviando...' : 'Próximo lote'}
                        </button>
                        <button type="button" className="btn-secondary gap-1" onClick={() => void setCampaignStatus(c.id, 'paused')}>
                          <Pause size={14} /> Pausar
                        </button>
                      </>
                    )}
                    {c.status === 'paused' && (
                      <button type="button" className="btn-secondary" onClick={() => void setCampaignStatus(c.id, 'running')}>
                        Retomar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      />

      {selected && (
        <div className="card p-4 space-y-3" data-testid="prospeccao-campaign-dashboard">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h3 className="font-semibold text-ink">{selected.name}</h3>
              {formatAudienceBadge(selected.audience_filter) && (
                <p className="text-xs text-ink-muted mt-0.5">{formatAudienceBadge(selected.audience_filter)}</p>
              )}
            </div>
            <p className="text-xs text-ink-muted">
              Fila {targetStats.pending} · Enviando {targetStats.sending} · Enviados {targetStats.sent} ·
              Respostas {targetStats.replied} · Falhas {targetStats.failed} · Ignorados {targetStats.skipped}
            </p>
          </div>
          {selected.channel === 'whatsapp' && (
            <p className="text-xs text-ink-muted">
              WhatsApp usa lote pequeno e delay de 45–120s. Para fila contínua com anti-ban, rode o worker em
              <code className="mx-1">prospeccao-worker</code>.
            </p>
          )}
          <p className="text-sm text-ink-muted whitespace-pre-wrap max-h-40 overflow-auto">{selected.body}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm table-divider">
              <thead>
                <tr className="bg-canvas">
                  <th className="text-left px-3 py-2 text-xs text-ink-muted">Lead</th>
                  <th className="text-left px-3 py-2 text-xs text-ink-muted">Contato</th>
                  <th className="text-left px-3 py-2 text-xs text-ink-muted">Status</th>
                </tr>
              </thead>
              <tbody>
                {targets.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-2 text-ink">{t.prospeccao_leads?.fantasia ?? t.lead_id}</td>
                    <td className="px-3 py-2 text-ink-muted">
                      {t.prospeccao_leads?.email || t.prospeccao_leads?.mobile || t.prospeccao_leads?.phone || '—'}
                    </td>
                    <td className="px-3 py-2 text-ink-muted">{TARGET_STATUS_LABELS[t.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Nova campanha">
        <div className="space-y-3">
          <input className="form-input" placeholder="Nome da campanha" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <select className="form-select" value={form.channel} onChange={(e) => {
            const channel = e.target.value as ProspeccaoChannel;
            setForm({
              ...form,
              channel,
              body: channel === 'email' ? DEFAULT_EMAIL_BODY : DEFAULT_WHATSAPP_BODY,
              daily_limit: channel === 'email' ? 200 : 60,
            });
          }}>
            <option value="email">E-mail</option>
            <option value="whatsapp">WhatsApp</option>
          </select>
          {form.channel === 'email' && (
            <input className="form-input" placeholder="Assunto" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
          )}
          <textarea className="form-input min-h-40" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          <p className="text-xs text-ink-muted">Placeholders: {'{nome}'}, {'{fantasia}'}, {'{cidade}'}</p>
          <label className="text-sm text-ink flex items-center gap-2">
            Limite diário
            <input type="number" className="form-input w-24" min={1} max={200} value={form.daily_limit} onChange={(e) => setForm({ ...form, daily_limit: Number(e.target.value) || 80 })} />
          </label>
          <label className="text-sm text-ink flex items-center gap-2">
            <input type="checkbox" checked={form.only_with_contact} onChange={(e) => setForm({ ...form, only_with_contact: e.target.checked })} />
            Só leads com {form.channel === 'email' ? 'e-mail' : 'telefone'}
          </label>
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Filtro geográfico</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(BRAZIL_REGIONS).map(([region, ufs]) => {
                const active = ufs.every((uf) => audience.states.includes(uf));
                return (
                  <button
                    key={region}
                    type="button"
                    className={`px-2 py-1 rounded text-xs border ${active ? 'bg-brass-500 text-white border-brass-500' : 'border-steel-600/30 text-steel-400'}`}
                    onClick={() => setForm((current) => {
                      const currentStates = new Set(current.audience.states);
                      if (active) ufs.forEach((uf) => currentStates.delete(uf));
                      else ufs.forEach((uf) => currentStates.add(uf));
                      return { ...current, audience: { ...current.audience, states: [...currentStates] } };
                    })}
                  >
                    {region}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1">
              {BRAZIL_UFS.map((uf) => {
                const active = audience.states.includes(uf);
                return (
                  <button
                    key={uf}
                    type="button"
                    data-testid={`audience-uf-${uf}`}
                    className={`px-1.5 py-0.5 rounded text-[11px] font-semibold border ${
                      active ? 'bg-brass-500 text-white border-brass-500' : 'border-steel-600/30 text-steel-400'
                    }`}
                    onClick={() => setForm((current) => ({
                      ...current,
                      audience: {
                        ...current.audience,
                        states: active
                          ? current.audience.states.filter((item) => item !== uf)
                          : [...current.audience.states, uf],
                      },
                    }))}
                  >
                    {uf}
                  </button>
                );
              })}
            </div>
            {audience.states.length === 0 ? (
              <p className="text-xs text-ink-muted">Selecione uma UF para listar as cidades cadastradas.</p>
            ) : (
              <div className="space-y-1.5">
                <input
                  className="form-input"
                  placeholder="Buscar cidade cadastrada"
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                />
                <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1 rounded-lg border border-steel-600/20 p-2">
                  {loadingCities && <p className="text-xs text-ink-muted">Carregando cidades…</p>}
                  {!loadingCities && cityOptions.length === 0 && (
                    <p className="text-xs text-ink-muted">Nenhuma cidade cadastrada nesta UF.</p>
                  )}
                  {cityOptions
                    .filter((row) => !citySearch.trim() || row.city.toLowerCase().includes(citySearch.trim().toLowerCase()))
                    .map((row) => {
                      const selectedCities = audience.cities ?? [];
                      const active = selectedCities.includes(row.city);
                      return (
                        <button
                          key={row.city}
                          type="button"
                          data-testid={`audience-city-${row.city}`}
                          className={`px-1.5 py-0.5 rounded text-[11px] border ${
                            active ? 'bg-brass-500 text-white border-brass-500' : 'border-steel-600/30 text-steel-400'
                          }`}
                          onClick={() => setForm((current) => {
                            const currentCities = current.audience.cities ?? [];
                            const next = active
                              ? currentCities.filter((city) => city !== row.city)
                              : [...currentCities, row.city];
                            return { ...current, audience: { ...current.audience, cities: next, city: next[0] ?? null } };
                          })}
                        >
                          {row.city} ({row.n})
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
            <p className="text-xs text-ink-muted" data-testid="audience-preview">
              {previewing
                ? 'Contando leads elegíveis…'
                : previewCount == null
                  ? 'Selecione UF ou cidade para recortar a fila.'
                  : `${previewCount} lead${previewCount === 1 ? '' : 's'} elegíveis${audience.states.length ? ` em ${audience.states.join(', ')}` : ''}${audience.cities?.length ? ` · ${audience.cities.join(', ')}` : ''}${form.only_with_contact ? ` com ${form.channel === 'email' ? 'e-mail' : 'telefone'}` : ''}.`}
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>Cancelar</button>
            <button
              type="button"
              className="btn-primary"
              disabled={saving || previewCount === 0}
              onClick={() => void createCampaign()}
            >
              {saving ? 'Criando...' : 'Criar e enfileirar'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
