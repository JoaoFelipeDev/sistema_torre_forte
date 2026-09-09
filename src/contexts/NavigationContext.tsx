import { createContext, ReactNode, useContext } from 'react';

const NavigationContext = createContext<(module: string) => void>(() => {});

export function NavigationProvider({
  onNavigate,
  children,
}: {
  onNavigate: (module: string) => void;
  children: ReactNode;
}) {
  return (
    <NavigationContext.Provider value={onNavigate}>
      {children}
    </NavigationContext.Provider>
  );
}

export function useNavigation() {
  return useContext(NavigationContext);
}

/** Sinaliza que a tela de OS deve abrir o modal de novo chamado ao montar */
export const OPEN_CHAMADO_KEY = 'torre_forte_open_chamado';

export function requestOpenChamado() {
  sessionStorage.setItem(OPEN_CHAMADO_KEY, '1');
}

export function consumeOpenChamadoRequest(): boolean {
  if (sessionStorage.getItem(OPEN_CHAMADO_KEY) !== '1') return false;
  sessionStorage.removeItem(OPEN_CHAMADO_KEY);
  return true;
}

/** Rascunho de OS preventiva (abre modal de nova OS com campos preenchidos) */
export const OPEN_PREVENTIVE_OS_KEY = 'torre_forte_open_preventive_os';

export interface PreventiveOsDraft {
  client_id: string;
  contract_id?: string;
  asset_type: 'veiculo' | 'embarcacao';
  vehicle_id?: string;
  vessel_id?: string;
  title: string;
  description: string;
  maintenance_type: 'preventiva';
  preventive_plan_id: string;
  meter_at_open?: number | null;
  planned_due_date?: string | null;
  interval_type: 'km' | 'horas' | 'dias';
}

export function requestOpenPreventiveOs(draft: PreventiveOsDraft) {
  sessionStorage.setItem(OPEN_PREVENTIVE_OS_KEY, JSON.stringify(draft));
}

export function consumeOpenPreventiveOsDraft(): PreventiveOsDraft | null {
  const raw = sessionStorage.getItem(OPEN_PREVENTIVE_OS_KEY);
  if (!raw) return null;
  sessionStorage.removeItem(OPEN_PREVENTIVE_OS_KEY);
  try {
    return JSON.parse(raw) as PreventiveOsDraft;
  } catch {
    return null;
  }
}

/** Deep-link a partir de notificação / alerta urgente */
export const OPEN_SERVICE_ORDER_KEY = 'torre_forte_open_service_order';
export const OPEN_CONTRACT_KEY = 'torre_forte_open_contract';
export const OPEN_PREVENTIVE_PLAN_KEY = 'torre_forte_open_preventive_plan';
export const OPEN_BUDGET_OS_KEY = 'torre_forte_open_budget_os';
export const OPEN_INVOICE_OS_KEY = 'torre_forte_open_invoice_os';
export const SUPPRESS_URGENT_MODAL_KEY = 'torre_forte_suppress_urgent_modal';
export const OPEN_TARGET_EVENT = 'torre-forte-open-target';

export type OpenTargetKind = 'service_order' | 'contract' | 'preventive_plan' | 'budget_os' | 'invoice_os';

function setOpenTarget(key: string, id: string, kind: OpenTargetKind) {
  sessionStorage.setItem(key, id);
  sessionStorage.setItem(SUPPRESS_URGENT_MODAL_KEY, '1');
  window.dispatchEvent(new CustomEvent(OPEN_TARGET_EVENT, { detail: { kind, id } }));
}

export function requestOpenServiceOrder(id: string) {
  setOpenTarget(OPEN_SERVICE_ORDER_KEY, id, 'service_order');
}

export function consumeOpenServiceOrderId(): string | null {
  const id = sessionStorage.getItem(OPEN_SERVICE_ORDER_KEY);
  if (!id) return null;
  sessionStorage.removeItem(OPEN_SERVICE_ORDER_KEY);
  return id;
}

export function requestOpenContract(id: string) {
  setOpenTarget(OPEN_CONTRACT_KEY, id, 'contract');
}

export function consumeOpenContractId(): string | null {
  const id = sessionStorage.getItem(OPEN_CONTRACT_KEY);
  if (!id) return null;
  sessionStorage.removeItem(OPEN_CONTRACT_KEY);
  return id;
}

export function requestOpenPreventivePlan(id: string) {
  setOpenTarget(OPEN_PREVENTIVE_PLAN_KEY, id, 'preventive_plan');
}

export function consumeOpenPreventivePlanId(): string | null {
  const id = sessionStorage.getItem(OPEN_PREVENTIVE_PLAN_KEY);
  if (!id) return null;
  sessionStorage.removeItem(OPEN_PREVENTIVE_PLAN_KEY);
  return id;
}

export function requestOpenBudgetOs(osId: string) {
  setOpenTarget(OPEN_BUDGET_OS_KEY, osId, 'budget_os');
}

export function consumeOpenBudgetOsId(): string | null {
  const id = sessionStorage.getItem(OPEN_BUDGET_OS_KEY);
  if (!id) return null;
  sessionStorage.removeItem(OPEN_BUDGET_OS_KEY);
  return id;
}

export function requestOpenInvoiceOs(osId: string) {
  setOpenTarget(OPEN_INVOICE_OS_KEY, osId, 'invoice_os');
}

export function consumeOpenInvoiceOsId(): string | null {
  const id = sessionStorage.getItem(OPEN_INVOICE_OS_KEY);
  if (!id) return null;
  sessionStorage.removeItem(OPEN_INVOICE_OS_KEY);
  return id;
}

export function consumeSuppressUrgentModal(): boolean {
  if (sessionStorage.getItem(SUPPRESS_URGENT_MODAL_KEY) !== '1') return false;
  sessionStorage.removeItem(SUPPRESS_URGENT_MODAL_KEY);
  return true;
}

export const OPEN_PROSPECCAO_LEAD_KEY = 'torre_forte_open_prospeccao_lead';

export function requestOpenProspeccaoLead(leadId: string) {
  sessionStorage.setItem(OPEN_PROSPECCAO_LEAD_KEY, leadId);
}

export function consumeOpenProspeccaoLeadId(): string | null {
  const id = sessionStorage.getItem(OPEN_PROSPECCAO_LEAD_KEY);
  if (!id) return null;
  sessionStorage.removeItem(OPEN_PROSPECCAO_LEAD_KEY);
  return id;
}
