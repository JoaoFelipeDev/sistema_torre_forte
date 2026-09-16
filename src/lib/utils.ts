export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

/** Máscara de moeda para inputs: 700 → "R$ 7,00" (dígitos = centavos) */
export function formatCurrencyInput(value: number): string {
  return formatCurrency(value || 0);
}

/** Converte dígitos digitados em reais: "700" → 7, "722" → 7.22 */
export function parseCurrencyInput(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  return Number(digits) / 100;
}

/** Máscara decimal pt-BR para inputs (ex.: 500 → "500,0") */
export function formatDecimalInput(value: number, fractionDigits = 1): string {
  if (!Number.isFinite(value) || value === 0) return '';
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

/** Converte dígitos digitados em decimal: "5000" → 500,0 (1 casa) */
export function parseDecimalInput(raw: string, fractionDigits = 1): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  return Number(digits) / 10 ** fractionDigits;
}

/** Converte texto pt-BR ou numérico simples em decimal (ex.: "105,0" → 105, "105" → 105) */
export function parseLocaleDecimal(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(/\./g, '').replace(',', '.');
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/** Inteiro sem separador de milhar — para anos, códigos, etc. */
export function formatPlainInteger(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '';
  return String(Math.trunc(value));
}

/** Máscara de inteiro pt-BR com separador de milhar (ex.: 50000 → "50.000") */
export function formatIntegerInput(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '';
  return Math.trunc(value).toLocaleString('pt-BR');
}

/** Converte dígitos digitados em inteiro: "50000" → 50000 */
export function parseIntegerInput(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  return Number(digits);
}

/** Máscara de percentual pt-BR (ex.: 15.5 → "15,50") */
export function formatPercentInput(value: number, fractionDigits = 2): string {
  if (!Number.isFinite(value) || value === 0) return '';
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

/** Converte dígitos digitados em percentual: "1550" → 15,50 (2 casas) */
export function parsePercentInput(raw: string, fractionDigits = 2): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  return Number(digits) / 10 ** fractionDigits;
}

/** Aplica limites min/max após parse */
export function clampNumber(value: number, min?: number, max?: number): number {
  let v = value;
  if (min != null) v = Math.max(min, v);
  if (max != null) v = Math.min(max, v);
  return v;
}

/** Soma meses a uma data YYYY-MM-DD e retorna YYYY-MM-DD */
export function addMonthsToDateInput(startDate: string, months: number): string {
  if (!startDate || !months) return '';
  const [y, m, d] = startDate.split('-').map(Number);
  if (!y || !m || !d) return '';
  const date = new Date(y, m - 1 + months, d);
  const yy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export const CONTRACT_DURATION_OPTIONS = [
  { value: 0, label: 'Personalizado' },
  { value: 12, label: '12 meses' },
  { value: 24, label: '24 meses' },
  { value: 36, label: '36 meses' },
  { value: 48, label: '48 meses' },
  { value: 60, label: '60 meses' },
] as const;

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleDateString('pt-BR');
}

export function formatDatetime(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString('pt-BR');
}

export function getContractBalance(contract: { total_value: number; committed_value: number }): number {
  return Math.max(0, contract.total_value - contract.committed_value);
}

export function getContractUsedPercent(contract: { total_value: number; committed_value: number }): number {
  if (contract.total_value === 0) return 0;
  return Math.min(100, (contract.committed_value / contract.total_value) * 100);
}

export const OS_STATUS_LABELS: Record<string, string> = {
  aberta: 'Aberta',
  em_analise: 'Em Análise',
  aguardando_diagnostico: 'Aguard. Diagnóstico',
  aguardando_orcamento: 'Aguard. Orçamento',
  aguardando_aprovacao: 'Aguard. Aprovação',
  aguardando_liberacao: 'Aguard. Liberação',
  aprovada: 'Aprovada',
  em_execucao: 'Em Execução',
  aguardando_confirmacao_cliente: 'Aguard. Confirmação Cliente',
  finalizada: 'Finalizada',
  faturada: 'Faturada',
  aguardando_validacao_pagamento: 'Aguard. Validação Pagamento',
  paga: 'Paga',
  cancelada: 'Cancelada',
  reprovada: 'Reprovada',
};

/** Rótulo amigável por perfil — cliente vê linguagem orientada à ação. */
export function getOsStatusLabel(status: string, role?: string | null): string {
  if (role === 'cliente') {
    const clientLabels: Record<string, string> = {
      aguardando_confirmacao_cliente: 'Aguardando a sua aprovação',
      aguardando_aprovacao: 'Aguardando sua escolha',
      aguardando_liberacao: 'Aguardando liberação',
      finalizada: 'Aguardando nota fiscal',
      faturada: 'Pendente de pagamento',
      aguardando_validacao_pagamento: 'Pagamento em validação',
      paga: 'Paga',
    };
    if (clientLabels[status]) return clientLabels[status];
  }
  if (role === 'credenciado') {
    const credLabels: Record<string, string> = {
      aguardando_confirmacao_cliente: 'Aguardando o cliente',
      finalizada: 'A faturar',
      faturada: 'A receber',
      aguardando_validacao_pagamento: 'Pagamento em validação',
      paga: 'Recebida',
    };
    if (credLabels[status]) return credLabels[status];
  }
  return OS_STATUS_LABELS[status] ?? status;
}

export const MAINTENANCE_TYPE_LABELS: Record<string, string> = {
  corretiva: 'Corretiva',
  preventiva: 'Preventiva',
  outros: 'Outros',
};

export const MAINTENANCE_TYPE_COLORS: Record<string, string> = {
  corretiva: 'bg-accent-orange/15 text-accent-orange',
  preventiva: 'bg-brass-500/15 text-brass-500',
  outros: 'bg-accent-purple/15 text-accent-purple',
};

export function getMaintenanceTypeLabel(type?: string | null): string {
  if (!type) return '—';
  return MAINTENANCE_TYPE_LABELS[type] ?? type;
}

export function getMaintenanceTypeBadgeClass(type?: string | null): string {
  if (!type) return 'bg-navy-800 text-steel-400';
  return MAINTENANCE_TYPE_COLORS[type] ?? 'bg-navy-800 text-steel-400';
}

export const OS_STATUS_COLORS: Record<string, string> = {
  aberta: 'bg-accent-gray/60 text-ink',
  em_analise: 'bg-accent-gray/50 text-ink-muted',
  aguardando_diagnostico: 'bg-accent-gray/50 text-ink-muted',
  aguardando_orcamento: 'bg-accent-gray/50 text-ink-muted',
  aguardando_aprovacao: 'bg-accent-orange/15 text-ink border border-accent-orange/30',
  aguardando_liberacao: 'bg-accent-orange/15 text-ink border border-accent-orange/30',
  aprovada: 'bg-brass-500/15 text-ink border border-brass-500/25',
  em_execucao: 'bg-accent-purple/15 text-ink border border-accent-purple/25',
  aguardando_confirmacao_cliente: 'bg-accent-orange/15 text-ink border border-accent-orange/30',
  finalizada: 'bg-brass-500/15 text-ink border border-brass-500/25',
  faturada: 'bg-accent-purple/15 text-ink border border-accent-purple/25',
  aguardando_validacao_pagamento: 'bg-accent-orange/15 text-ink border border-accent-orange/30',
  paga: 'bg-accent-gray/50 text-ink-muted',
  cancelada: 'bg-signal-red-600/10 text-signal-red-600',
  reprovada: 'bg-signal-red-600/10 text-signal-red-600',
};

export const BUDGET_STATUS_LABELS: Record<string, string> = {
  pendente: 'Pendente',
  aprovado: 'Aprovado',
  reprovado: 'Reprovado',
  ajuste_solicitado: 'Ajuste Solicitado',
};

export const BUDGET_STATUS_COLORS: Record<string, string> = {
  pendente: 'bg-brass-500/10 text-brass-500',
  aprovado: 'bg-signal-green-600/10 text-signal-green-600',
  reprovado: 'bg-signal-red-600/10 text-signal-red-600',
  ajuste_solicitado: 'bg-steel-600/10 text-steel-600',
};

export const ASSET_STATUS_LABELS: Record<string, string> = {
  ativo: 'Ativo',
  inativo: 'Inativo',
  em_manutencao: 'Em Manutenção',
  bloqueado: 'Bloqueado',
  vendido: 'Vendido',
};

export const ASSET_STATUS_COLORS: Record<string, string> = {
  ativo: 'bg-brass-500/15 text-brass-500',
  inativo: 'bg-accent-gray/40 text-ink-muted',
  em_manutencao: 'bg-accent-orange/15 text-accent-orange',
  bloqueado: 'bg-signal-red-600/15 text-signal-red-600',
  vendido: 'bg-accent-gray/40 text-ink-muted',
};

export const CONTRACT_STATUS_LABELS: Record<string, string> = {
  ativo: 'Ativo',
  encerrado: 'Encerrado',
  suspenso: 'Suspenso',
  em_renovacao: 'Em Renovação',
};

export const CREDENCIADO_TYPE_LABELS: Record<string, string> = {
  oficina_mecanica: 'Oficina Mecânica',
  empresa_nautica: 'Empresa Náutica',
  estaleiro: 'Estaleiro',
  prestador: 'Prestador',
};
