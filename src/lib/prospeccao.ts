import type {
  ProspeccaoCampaignStatus,
  ProspeccaoLeadStatus,
  ProspeccaoTargetStatus,
} from '../types';

export const LEAD_STATUS_LABELS: Record<ProspeccaoLeadStatus, string> = {
  novo: 'Novo',
  contatado: 'Contatado',
  em_conversa: 'Em conversa',
  interessado: 'Interessado',
  recusou: 'Recusou',
  pronto_cadastro: 'Pronto p/ cadastro',
  credenciado: 'Credenciado',
  invalido: 'Inválido',
};

export const LEAD_STATUS_COLORS: Record<ProspeccaoLeadStatus, string> = {
  novo: 'bg-steel-500/15 text-steel-300',
  contatado: 'bg-brass-500/15 text-brass-400',
  em_conversa: 'bg-accent-orange/15 text-accent-orange',
  interessado: 'bg-emerald-500/10 text-emerald-400',
  recusou: 'bg-red-500/10 text-red-400',
  pronto_cadastro: 'bg-brass-500/15 text-brass-500',
  credenciado: 'bg-signal-green-600/15 text-signal-green-600',
  invalido: 'bg-steel-600/20 text-steel-500',
};

export const CAMPAIGN_STATUS_LABELS: Record<ProspeccaoCampaignStatus, string> = {
  draft: 'Rascunho',
  running: 'Em andamento',
  paused: 'Pausada',
  completed: 'Concluída',
  cancelled: 'Cancelada',
};

export const TARGET_STATUS_LABELS: Record<ProspeccaoTargetStatus, string> = {
  pending: 'Na fila',
  sending: 'Enviando',
  sent: 'Enviado',
  failed: 'Falhou',
  skipped: 'Ignorado',
  replied: 'Respondeu',
};

export const DEFAULT_EMAIL_SUBJECT = 'Torre Forte — rede credenciada de manutenção';

export const DEFAULT_EMAIL_BODY = `Olá {nome},

Sou da Torre Forte, uma rede que conecta oficinas e prestadores a contratos de manutenção de frota e embarcações.

Entrar na rede significa receber demandas de clientes já contratados, com cotação e pagamento organizados. A avaliação de cadastro fica com o nosso gestor.

Se fizer sentido para {fantasia} em {cidade}, responda este e-mail que eu te oriento nos próximos passos.

Abraço,
Equipe Torre Forte`;

export const DEFAULT_WHATSAPP_BODY = `Olá {nome}, tudo bem? Aqui é da Torre Forte.

Conectamos oficinas a contratos de manutenção de frota e embarcações — cotação e pagamento organizados.

Faz sentido conversar sobre {fantasia} entrar na rede?`;

export function greetingFromName(raw?: string | null): string {
  const cleaned = (raw ?? '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–]+/, '')
    .trim();
  if (!cleaned) return 'tudo bem';
  const first = cleaned.split(/[\s\-/|]+/)[0] ?? cleaned;
  const titled = first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  return titled.length > 1 ? titled : 'tudo bem';
}

export function personalizeTemplate(
  template: string,
  lead: { fantasia?: string | null; city?: string | null },
): string {
  return template
    .split('{nome}').join(greetingFromName(lead.fantasia))
    .split('{fantasia}').join(lead.fantasia?.trim() || 'sua empresa')
    .split('{cidade}').join(lead.city?.trim() || 'sua cidade');
}

export function digitsOnly(value?: string | null): string {
  return (value ?? '').replace(/\D/g, '');
}

export function formatPhoneBr(value?: string | null): string {
  const d = digitsOnly(value);
  if (!d) return '—';
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return value ?? '—';
}

export function bestPhone(lead: { mobile?: string | null; phone?: string | null }): string {
  return digitsOnly(lead.mobile) || digitsOnly(lead.phone);
}

export function toWhatsAppPhone(raw: string): string {
  const d = digitsOnly(raw);
  if (!d) return '';
  if (d.startsWith('55') && d.length >= 12) return d;
  return `55${d}`;
}
