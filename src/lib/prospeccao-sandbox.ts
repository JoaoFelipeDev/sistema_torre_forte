import { supabase } from './supabase';
import {
  DEFAULT_EMAIL_BODY,
  DEFAULT_EMAIL_SUBJECT,
  DEFAULT_WHATSAPP_BODY,
  digitsOnly,
  personalizeTemplate,
} from './prospeccao';

export type SandboxChannel = 'email' | 'whatsapp';

export interface SandboxStartInput {
  channels: SandboxChannel[];
  email: string;
  mobile: string;
  fantasia: string;
  city: string;
}

export interface SandboxResult {
  lead_id?: string;
  sent?: string[];
  errors?: string[];
  status?: string;
  warning?: string;
  error?: string;
}

function functionMissing(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const message = 'message' in error ? String((error as { message?: string }).message ?? '') : '';
  if (/Failed to send a request to the Edge Function/i.test(message)) return true;
  const ctx = (error as { context?: { status?: number } }).context;
  return ctx?.status === 404;
}

function describeError(error: unknown, data: SandboxResult | null): string {
  if (data?.error) return data.error;
  if (functionMissing(error)) {
    return 'A function prospeccao-sandbox ainda não foi publicada. Tentando o fluxo alternativo…';
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Não foi possível concluir o sandbox.';
}

async function invokeSandbox(body: Record<string, unknown>): Promise<{ data: SandboxResult | null; missing: boolean; error?: string }> {
  const { data, error } = await supabase.functions.invoke('prospeccao-sandbox', { body });
  const payload = (data ?? null) as SandboxResult | null;
  if (functionMissing(error)) return { data: payload, missing: true };
  if (error || payload?.error) {
    return { data: payload, missing: false, error: describeError(error, payload) };
  }
  return { data: payload, missing: false };
}

async function insertSandboxLead(input: SandboxStartInput) {
  const useEmail = input.channels.includes('email');
  const useWhatsapp = input.channels.includes('whatsapp');
  const row = {
    fantasia: input.fantasia.trim() || 'Oficina Sandbox',
    city: input.city.trim() || 'São Paulo',
    state: 'SP',
    country: 'BR',
    email: useEmail ? input.email.trim().toLowerCase() : null,
    mobile: useWhatsapp ? digitsOnly(input.mobile) : null,
    source: 'sandbox',
    is_sandbox: true,
    status: 'novo',
    ai_enabled: true,
    notes: 'Lead de sandbox — não entra em campanha real nem na fila de aprovação.',
  };
  const first = await supabase.from('prospeccao_leads').insert(row).select('*').single();
  if (!first.error) return first;
  if (!/is_sandbox/i.test(first.error.message)) return first;
  const { is_sandbox: _unusedSandboxFlag, ...withoutColumn } = row;
  void _unusedSandboxFlag;
  return supabase.from('prospeccao_leads').insert(withoutColumn).select('*').single();
}

async function startViaDispatch(input: SandboxStartInput): Promise<SandboxResult> {
  const created = await insertSandboxLead(input);
  if (created.error || !created.data) {
    const msg = created.error?.message ?? 'Não foi possível criar o lead de teste.';
    if (/is_sandbox/i.test(msg) || /schema cache/i.test(msg)) {
      return { error: 'Rode a migration 20260911190000_prospeccao_sandbox.sql no SQL Editor do Supabase.' };
    }
    return { error: msg };
  }
  const lead = created.data;
  const persona = { fantasia: lead.fantasia, city: lead.city };
  const sent: string[] = [];
  const errors: string[] = [];

  if (input.channels.includes('email')) {
    const text = personalizeTemplate(DEFAULT_EMAIL_BODY, persona);
    const { error: insertErr } = await supabase.from('prospeccao_messages').insert({
      lead_id: lead.id,
      channel: 'email',
      direction: 'outbound',
      body: text,
      generated_by: 'sistema',
    });
    if (insertErr) errors.push(`E-mail: ${insertErr.message}`);
    else {
      const { error: sendErr } = await supabase.functions.invoke('prospeccao-dispatch', {
        body: { lead_id: lead.id, channel: 'email', body: text, subject: DEFAULT_EMAIL_SUBJECT },
      });
      if (sendErr) errors.push(`E-mail: ${sendErr.message}`);
      else sent.push('email');
    }
  }

  if (input.channels.includes('whatsapp')) {
    const text = personalizeTemplate(DEFAULT_WHATSAPP_BODY, persona);
    const { error: insertErr } = await supabase.from('prospeccao_messages').insert({
      lead_id: lead.id,
      channel: 'whatsapp',
      direction: 'outbound',
      body: text,
      generated_by: 'sistema',
    });
    if (insertErr) errors.push(`WhatsApp: ${insertErr.message}`);
    else {
      const { error: sendErr } = await supabase.functions.invoke('prospeccao-dispatch', {
        body: { lead_id: lead.id, channel: 'whatsapp', body: text },
      });
      if (sendErr) errors.push(`WhatsApp: ${sendErr.message}`);
      else sent.push('whatsapp');
    }
  }

  if (sent.length === 0) {
    await supabase.from('prospeccao_leads').delete().eq('id', lead.id);
    return { error: errors.join(' ') || 'Nenhum canal enviou.' };
  }

  await supabase.from('prospeccao_leads').update({
    status: 'contatado',
    last_contacted_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', lead.id);

  return { lead_id: lead.id, sent, errors };
}

export function validateSandboxStart(input: SandboxStartInput): string | null {
  if (input.channels.length === 0) return 'Marque e-mail e/ou WhatsApp.';
  if (input.channels.includes('email') && !input.email.trim()) {
    return 'Informe o e-mail que vai receber o teste.';
  }
  if (input.channels.includes('whatsapp') && digitsOnly(input.mobile).length < 10) {
    return 'Informe o WhatsApp que vai receber o teste.';
  }
  return null;
}

export async function startSandbox(input: SandboxStartInput): Promise<SandboxResult> {
  const invalid = validateSandboxStart(input);
  if (invalid) return { error: invalid };

  const primary = await invokeSandbox({ action: 'start', ...input });
  if (!primary.missing) return primary.error ? { error: primary.error } : (primary.data ?? {});
  return startViaDispatch(input);
}

export async function replySandbox(leadId: string, body: string, channel: SandboxChannel, phone?: string | null, email?: string | null): Promise<SandboxResult> {
  const primary = await invokeSandbox({ action: 'reply', lead_id: leadId, body, channel });
  if (!primary.missing) return primary.error ? { error: primary.error } : (primary.data ?? {});

  if (channel === 'email' && email) {
    const { error } = await supabase.functions.invoke('prospeccao-inbound', {
      body: { from: email, text: body },
    });
    if (error) return { error: error.message };
    return { status: 'em_conversa' };
  }

  const { error } = await supabase.functions.invoke('prospeccao-inbound', {
    body: { phone: digitsOnly(phone), text: { message: body }, fromMe: false },
  });
  if (error) return { error: error.message };
  return { status: 'em_conversa' };
}

export async function stopSandbox(leadId: string): Promise<SandboxResult> {
  const primary = await invokeSandbox({ action: 'stop', lead_id: leadId });
  if (!primary.missing) return primary.error ? { error: primary.error } : (primary.data ?? {});

  const { error } = await supabase.from('prospeccao_leads').update({
    ai_enabled: false,
    status: 'invalido',
    email: null,
    mobile: null,
    phone: null,
    updated_at: new Date().toISOString(),
    notes: 'Sandbox encerrado. Contato anulado para não interceptar o webhook real.',
  }).eq('id', leadId);
  if (error) return { error: error.message };
  return {};
}
