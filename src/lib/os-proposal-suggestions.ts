export type ProposalItemType = 'peca' | 'servico' | 'mao_de_obra';

export interface ProposalSuggestionItem {
  item_type: ProposalItemType;
  description: string;
  quantity: number;
  unit_price: number;
  brand?: string | null;
  origin?: 'original' | 'genuino' | null;
  confidence?: number;
}

export interface ProposalSuggestions {
  items: ProposalSuggestionItem[];
  notes_suggestion?: string | null;
}

const ITEM_TYPES = new Set<ProposalItemType>(['peca', 'servico', 'mao_de_obra']);

export function osSuggestionSource(os: {
  title?: string | null;
  description?: string | null;
  diagnosis?: string | null;
  asset_type?: string | null;
}): string {
  return [os.title ?? '', os.description ?? '', os.diagnosis ?? '', os.asset_type ?? '']
    .map((part) => part.trim())
    .join('|');
}

export function hashOsText(os: Parameters<typeof osSuggestionSource>[0]): string {
  const source = osSuggestionSource(os);
  let hash = 2166136261;
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export function sanitizeSuggestions(raw: unknown): ProposalSuggestions {
  const data = (raw ?? {}) as Partial<ProposalSuggestions>;
  const items = (Array.isArray(data.items) ? data.items : [])
    .filter((item): item is ProposalSuggestionItem => (
      Boolean(item)
      && ITEM_TYPES.has(item.item_type)
      && Boolean(String(item.description ?? '').trim())
    ))
    .slice(0, 20)
    .map((item) => ({
      item_type: item.item_type,
      description: String(item.description).trim(),
      quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
      unit_price: 0,
      brand: item.brand ?? null,
      origin: item.origin === 'original' || item.origin === 'genuino' ? item.origin : null,
      confidence: item.confidence,
    }));
  const notes = String(data.notes_suggestion ?? '').trim();
  return { items, notes_suggestion: notes || null };
}

export function suggestionsToBudgetItems<T extends {
  item_type: ProposalItemType;
  description: string;
  quantity: number;
  unit_price: number;
  sku: string;
  brand: string;
  origin: string;
  discount_percent: string;
}>(
  suggestions: ProposalSuggestions,
  discounts: { parts: number; services: number },
  emptyItem: T,
): T[] {
  const items = sanitizeSuggestions(suggestions).items;
  if (!items.length) return [{ ...emptyItem }];
  return items.map((item) => ({
    ...emptyItem,
    item_type: item.item_type,
    description: item.description,
    quantity: item.quantity,
    unit_price: 0,
    brand: item.brand ?? '',
    origin: item.origin ?? '',
    discount_percent: String(item.item_type === 'peca' ? discounts.parts : discounts.services),
  }));
}

export async function fetchOrSuggestProposalItems(
  serviceOrderId: string,
  options?: { force?: boolean },
): Promise<ProposalSuggestions> {
  const { supabase } = await import('./supabase');
  const { data, error } = await supabase.functions.invoke('suggest-os-proposal-items', {
    body: { service_order_id: serviceOrderId, force: Boolean(options?.force) },
  });
  if (error) throw new Error(error.message || 'Não consegui ler a descrição da OS.');
  const payload = data as { error?: string; suggestions?: unknown };
  if (payload?.error) throw new Error(payload.error);
  return sanitizeSuggestions(payload?.suggestions);
}
