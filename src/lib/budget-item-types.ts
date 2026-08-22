/** Rótulos de exibição — o tipo interno `mao_de_obra` agrupa materiais consumíveis. */
export const BUDGET_ITEM_TYPE_LABELS: Record<'peca' | 'servico' | 'mao_de_obra', string> = {
  peca: 'Peça',
  servico: 'Serviço',
  mao_de_obra: 'Material',
};

export const BUDGET_SECTION_LABELS: Record<'peca' | 'servico' | 'mao_de_obra', string> = {
  peca: 'Peças',
  servico: 'Serviços',
  mao_de_obra: 'Material',
};

export const BUDGET_ITEM_TYPE_ORDER = ['peca', 'servico', 'mao_de_obra'] as const;
