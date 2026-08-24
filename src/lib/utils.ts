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
  paga: 'Paga',
  cancelada: 'Cancelada',
  reprovada: 'Reprovada',
};

export const OS_STATUS_COLORS: Record<string, string> = {
  aberta: 'bg-brass-500/10 text-brass-500',
  em_analise: 'bg-accent-gray/50 text-ink-muted',
  aguardando_diagnostico: 'bg-accent-gray/50 text-ink-muted',
  aguardando_orcamento: 'bg-accent-gray/50 text-ink-muted',
  aguardando_aprovacao: 'bg-brass-500/10 text-brass-500',
  aguardando_liberacao: 'bg-accent-orange/15 text-accent-orange',
  aprovada: 'bg-brass-500/10 text-brass-500',
  em_execucao: 'bg-accent-purple/15 text-accent-purple',
  aguardando_confirmacao_cliente: 'bg-amber-500/10 text-amber-300',
  finalizada: 'bg-brass-500/10 text-brass-500',
  faturada: 'bg-accent-purple/15 text-accent-purple',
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
