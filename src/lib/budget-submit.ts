import { supabase } from './supabase';

export interface BudgetSubmitItem {
  item_type: 'peca' | 'servico' | 'mao_de_obra';
  description: string;
  quantity: number;
  unit_price: number;
  sku?: string | null;
  brand?: string | null;
  category?: string | null;
  origin?: string | null;
  discount_percent?: number;
  labor_minutes?: number | null;
  hourly_rate?: number | null;
  warranty_months?: number | null;
  warranty_km?: number | null;
}

export interface BudgetSubmitMeta {
  delivery_days?: number | null;
  valid_until?: string | null;
  start_forecast?: string | null;
}

export async function submitBudgetProposal(params: {
  serviceOrderId: string;
  credenciadoId: string;
  totalParts: number;
  totalServices: number;
  totalLabor: number;
  notes?: string;
  items: BudgetSubmitItem[];
  meta?: BudgetSubmitMeta;
}): Promise<{ budgetId: string | null; error: string | null }> {
  const { data, error } = await supabase.rpc('submit_budget_proposal', {
    p_service_order_id: params.serviceOrderId,
    p_credenciado_id: params.credenciadoId,
    p_total_parts: params.totalParts,
    p_total_services: params.totalServices,
    p_total_labor: params.totalLabor,
    p_notes: params.notes ?? null,
    p_items: params.items,
    p_meta: {
      delivery_days: params.meta?.delivery_days != null ? String(params.meta.delivery_days) : '',
      valid_until: params.meta?.valid_until ?? '',
      start_forecast: params.meta?.start_forecast ?? '',
    },
  });

  if (error) return { budgetId: null, error: error.message };
  if (!data) return { budgetId: null, error: 'Não foi possível registrar a proposta.' };
  return { budgetId: String(data), error: null };
}
