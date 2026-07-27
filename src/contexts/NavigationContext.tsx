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
