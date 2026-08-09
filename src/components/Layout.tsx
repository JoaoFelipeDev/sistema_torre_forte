import { ReactNode, useState } from 'react';
import { Menu, X } from 'lucide-react';
import Sidebar from './Sidebar';
import NotificationBell from './NotificationBell';
import { NavigationProvider } from '../contexts/NavigationContext';

interface LayoutProps {
  activeModule: string;
  onNavigate: (module: string) => void;
  children: ReactNode;
}

export default function Layout({ activeModule, onNavigate, children }: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  function navigate(module: string) {
    onNavigate(module);
    setMobileOpen(false);
  }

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
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-paper border-b border-accent-gray">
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

        <main className="flex-1 overflow-y-auto bg-canvas">
          <NavigationProvider onNavigate={navigate}>
            {children}
          </NavigationProvider>
        </main>
      </div>
    </div>
  );
}
