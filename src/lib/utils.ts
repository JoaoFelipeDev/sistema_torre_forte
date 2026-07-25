export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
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
  aprovada: 'Aprovada',
  em_execucao: 'Em Execução',
  finalizada: 'Finalizada',
  faturada: 'Faturada',
  paga: 'Paga',
  cancelada: 'Cancelada',
  reprovada: 'Reprovada',
};

export const OS_STATUS_COLORS: Record<string, string> = {
  aberta: 'bg-blue-50 text-blue-700',
  em_analise: 'bg-yellow-50 text-yellow-700',
  aguardando_diagnostico: 'bg-orange-50 text-orange-700',
  aguardando_orcamento: 'bg-orange-50 text-orange-700',
  aguardando_aprovacao: 'bg-amber-50 text-amber-700',
  aprovada: 'bg-emerald-50 text-emerald-700',
  em_execucao: 'bg-cyan-50 text-cyan-700',
  finalizada: 'bg-green-50 text-green-700',
  faturada: 'bg-teal-50 text-teal-700',
  paga: 'bg-green-100 text-green-800',
  cancelada: 'bg-gray-100 text-gray-600',
  reprovada: 'bg-red-50 text-red-700',
};

export const BUDGET_STATUS_LABELS: Record<string, string> = {
  pendente: 'Pendente',
  aprovado: 'Aprovado',
  reprovado: 'Reprovado',
  ajuste_solicitado: 'Ajuste Solicitado',
};

export const BUDGET_STATUS_COLORS: Record<string, string> = {
  pendente: 'bg-yellow-50 text-yellow-700',
  aprovado: 'bg-emerald-50 text-emerald-700',
  reprovado: 'bg-red-50 text-red-700',
  ajuste_solicitado: 'bg-orange-50 text-orange-700',
};

export const ASSET_STATUS_LABELS: Record<string, string> = {
  ativo: 'Ativo',
  inativo: 'Inativo',
  em_manutencao: 'Em Manutenção',
  bloqueado: 'Bloqueado',
  vendido: 'Vendido',
};

export const ASSET_STATUS_COLORS: Record<string, string> = {
  ativo: 'bg-emerald-50 text-emerald-700',
  inativo: 'bg-gray-100 text-gray-600',
  em_manutencao: 'bg-orange-50 text-orange-700',
  bloqueado: 'bg-red-50 text-red-700',
  vendido: 'bg-slate-100 text-slate-600',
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
