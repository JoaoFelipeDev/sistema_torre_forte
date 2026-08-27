import { ReactNode, useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import Sidebar from './Sidebar';
import NotificationBell from './NotificationBell';
import UrgentAlertsBanner from './UrgentAlertsBanner';
import UrgentAlertModal from './UrgentAlertModal';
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [urgentModalOpen, setUrgentModalOpen] = useState(false);
  const { urgentItems, criticalItems, loading: urgentLoading, refresh: refreshUrgent } = useUrgentNotifications();
  const prevModuleRef = useRef(activeModule);
  const isFirstMount = useRef(true);

  function navigate(module: string) {
    onNavigate(module);
    setMobileOpen(false);
  }

  async function handleAcknowledge(notification: AppNotification) {
    await acknowledgeNotification(notification.id);
    setUrgentModalOpen(false);
    await refreshUrgent();
  }

  useEffect(() => {
    if (urgentLoading || criticalItems.length === 0) return;

    if (isFirstMount.current) {
      isFirstMount.current = false;
      setUrgentModalOpen(true);
      prevModuleRef.current = activeModule;
      return;
    }

    if (prevModuleRef.current !== activeModule) {
      prevModuleRef.current = activeModule;
      if (consumeSuppressUrgentModal()) {
        setUrgentModalOpen(false);
        return;
      }
      setUrgentModalOpen(true);
    }
  }, [activeModule, criticalItems.length, urgentLoading]);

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
