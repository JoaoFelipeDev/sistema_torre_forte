import { ReactNode, useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import Sidebar from './Sidebar';
import NotificationBell from './NotificationBell';
import UrgentAlertsBanner from './UrgentAlertsBanner';
import UrgentAlertModal from './UrgentAlertModal';
import { useAuth } from '../contexts/AuthContext';
import { consumeSuppressUrgentModal, NavigationProvider } from '../contexts/NavigationContext';
import { useUrgentNotifications } from '../hooks/useUrgentNotifications';
import { acknowledgeNotification } from '../lib/notifications';
import type { AppNotification } from '../lib/notifications';

interface LayoutProps {
  activeModule: string;
  onNavigate: (module: string) => void;
  children: ReactNode;
}

export default function Layout({ activeModule, onNavigate, children }: LayoutProps) {
  const { profile } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [urgentModalOpen, setUrgentModalOpen] = useState(false);
  const { urgentItems, loading: urgentLoading, refresh: refreshUrgent } = useUrgentNotifications();
  const prevModuleRef = useRef(activeModule);
  const prevUrgentCountRef = useRef(0);
  const didAutoOpenRef = useRef(false);
  const profileKeyRef = useRef<string | null>(null);

  // Troca de usuário (ex.: credenciado 1 → 2): reinicia auto-open do modal
  useEffect(() => {
    const key = profile?.id ?? null;
    if (profileKeyRef.current === key) return;
    profileKeyRef.current = key;
    didAutoOpenRef.current = false;
    prevUrgentCountRef.current = 0;
    prevModuleRef.current = activeModule;
  }, [profile?.id, activeModule]);

  function navigate(module: string) {
    onNavigate(module);
    setMobileOpen(false);
  }

  async function handleAcknowledge(notification: AppNotification) {
    await acknowledgeNotification(notification.id);
    await refreshUrgent();
  }

  // Abre o modal em: 1º carregamento com pendências, nova pendência, ou troca de módulo.
  // Antes só abria para criticalItems — avisos (warning) mostravam o banner mas o modal
  // nunca aparecia, o que parecia “caixa de aviso que não abre” para o gestor.
  useEffect(() => {
    if (urgentLoading) return;

    const count = urgentItems.length;
    if (count === 0) {
      prevUrgentCountRef.current = 0;
      setUrgentModalOpen(false);
      return;
    }

    if (!didAutoOpenRef.current) {
      didAutoOpenRef.current = true;
      prevModuleRef.current = activeModule;
      prevUrgentCountRef.current = count;
      setUrgentModalOpen(true);
      return;
    }

    if (count > prevUrgentCountRef.current) {
      prevUrgentCountRef.current = count;
      setUrgentModalOpen(true);
      return;
    }
    prevUrgentCountRef.current = count;

    if (prevModuleRef.current !== activeModule) {
      prevModuleRef.current = activeModule;
      if (consumeSuppressUrgentModal()) {
        setUrgentModalOpen(false);
        return;
      }
      setUrgentModalOpen(true);
    }
  }, [activeModule, urgentItems.length, urgentLoading]);

  return (
    <div className="flex h-screen overflow-hidden bg-canvas">
      <div className="hidden lg:flex">
        <Sidebar activeModule={activeModule} onNavigate={navigate} />
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 flex">
            <Sidebar activeModule={activeModule} onNavigate={navigate} />
            <button onClick={() => setMobileOpen(false)} className="theme-dark absolute top-4 right-4 text-fog-100">
              <X size={20} />
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-paper border-b border-accent-gray shrink-0">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileOpen(true)} className="text-ink lg:hidden" data-testid="mobile-menu-toggle">
              <Menu size={22} />
            </button>
            <div className="flex items-center gap-2 lg:hidden">
              <img
                src="/logo-torre-forte.png"
                alt="Torre Forte"
                className="w-7 h-7 rounded-lg object-cover border border-accent-gray"
              />
              <span className="text-ink font-display font-semibold text-sm">Torre Forte</span>
            </div>
            <span className="hidden lg:block text-ink-muted text-xs font-display uppercase tracking-wider">Painel operacional</span>
          </div>
          <NotificationBell onNavigate={navigate} />
        </div>

        <UrgentAlertsBanner
          items={urgentItems}
          onNavigate={navigate}
          onOpenModal={() => setUrgentModalOpen(true)}
          onAcknowledge={(n) => void handleAcknowledge(n)}
        />

        <main className="flex-1 overflow-y-auto bg-canvas">
          <NavigationProvider onNavigate={navigate}>
            {children}
          </NavigationProvider>
        </main>
      </div>

      <UrgentAlertModal
        open={urgentModalOpen && urgentItems.length > 0}
        items={urgentItems}
        onClose={() => setUrgentModalOpen(false)}
        onNavigate={navigate}
        onAcknowledge={(n) => void handleAcknowledge(n)}
      />
    </div>
  );
}
