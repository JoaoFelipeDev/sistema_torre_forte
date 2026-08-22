export type ContractObjective = 'servico' | 'material' | 'misto' | 'outro';

export const CONTRACT_OBJECTIVE_LABELS: Record<ContractObjective, string> = {
  servico: 'Serviços / manutenção',
  material: 'Fornecimento de materiais',
  misto: 'Serviços e materiais',
  outro: 'Outro',
};

export const CONTRACT_OBJECTIVE_OPTIONS = Object.entries(CONTRACT_OBJECTIVE_LABELS) as [
  ContractObjective,
  string,
][];

export function contractObjectiveLabel(value: string | null | undefined): string {
  if (!value) return CONTRACT_OBJECTIVE_LABELS.servico;
  return CONTRACT_OBJECTIVE_LABELS[value as ContractObjective] ?? value;
}

/** Contagem por alvo (útil em resumo de relatório). */
export function countByContractObjective<T extends { contract_objective?: string | null; status?: string }>(
  rows: T[],
  statusFilter?: string,
): Record<ContractObjective, number> {
  const base = statusFilter ? rows.filter((r) => r.status === statusFilter) : rows;
  const count = (key: ContractObjective) =>
    base.filter((r) => (r.contract_objective ?? 'servico') === key).length;
  return {
    servico: count('servico'),
    material: count('material'),
    misto: count('misto'),
    outro: count('outro'),
  };
}
