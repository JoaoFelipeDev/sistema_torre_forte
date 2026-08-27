import { supabase } from './supabase';
import { ServiceOrder } from '../types';

export const CREDENCIADO_OS_SELECT =
  '*, clients(razao_social), vehicles(plate, brand, model), vessels(name), contracts(contract_number, contractual_discount_percent, parts_discount_percent, services_discount_percent, tax_withholding)';

export type CredenciadoServiceOrder = Omit<ServiceOrder, 'clients' | 'vehicles' | 'vessels' | 'contracts'> & {
  clients?: { razao_social: string };
  vehicles?: { plate: string; brand: string; model: string };
  vessels?: { name: string };
  contracts?: {
    contract_number?: string;
    contractual_discount_percent?: number;
    parts_discount_percent?: number;
    services_discount_percent?: number;
    tax_withholding?: boolean;
  };
};

function mergeOrders(
  assigned: CredenciadoServiceOrder[] | null | undefined,
  invited: CredenciadoServiceOrder[] | null | undefined,
): CredenciadoServiceOrder[] {
  const byId = new Map<string, CredenciadoServiceOrder>();
  for (const o of [...(assigned ?? []), ...(invited ?? [])]) byId.set(o.id, o);
  return Array.from(byId.values()).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** OS atribuídas ao credenciado + OS convidadas via "Direcionar cotação". */
export async function fetchCredenciadoServiceOrders(
  credenciadoId: string,
): Promise<{ orders: CredenciadoServiceOrder[]; error: string | null }> {
  const [{ data: invites, error: invitesError }, { data: assigned, error: assignedError }] = await Promise.all([
    supabase.from('service_order_invites').select('service_order_id').eq('credenciado_id', credenciadoId),
    supabase
      .from('service_orders')
      .select(CREDENCIADO_OS_SELECT)
      .eq('credenciado_id', credenciadoId)
      .order('created_at', { ascending: false }),
  ]);

  if (invitesError) {
    return { orders: mergeOrders(assigned as CredenciadoServiceOrder[], []), error: invitesError.message };
  }

  const inviteIds = [...new Set((invites ?? []).map((i) => i.service_order_id))];
  let invited: CredenciadoServiceOrder[] = [];
  if (inviteIds.length > 0) {
    const { data, error } = await supabase
      .from('service_orders')
      .select(CREDENCIADO_OS_SELECT)
      .in('id', inviteIds)
      .order('created_at', { ascending: false });
    if (error) {
      return {
        orders: mergeOrders(assigned as CredenciadoServiceOrder[], []),
        error: error.message,
      };
    }
    invited = (data ?? []) as CredenciadoServiceOrder[];
  }

  return {
    orders: mergeOrders(assigned as CredenciadoServiceOrder[], invited),
    error: assignedError?.message ?? null,
  };
}

export async function fetchCredenciadoServiceOrderById(
  id: string,
): Promise<{ order: CredenciadoServiceOrder | null; error: string | null }> {
  const { data, error } = await supabase
    .from('service_orders')
    .select(CREDENCIADO_OS_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) return { order: null, error: error.message };
  return { order: (data as CredenciadoServiceOrder | null) ?? null, error: null };
}
