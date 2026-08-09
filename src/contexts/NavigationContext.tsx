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
