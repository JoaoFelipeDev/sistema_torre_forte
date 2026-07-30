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
    <div className="flex h-screen overflow-hidden bg-navy-950">
      <div className="hidden lg:flex">
        <Sidebar activeModule={activeModule} onNavigate={navigate} />
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="absolute inset-0 bg-navy-950/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 flex">
            <Sidebar activeModule={activeModule} onNavigate={navigate} />
            <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-4 text-fog-100">
              <X size={20} />
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-navy-900 border-b border-steel-600/20">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileOpen(true)} className="text-fog-100 lg:hidden">
              <Menu size={22} />
            </button>
            <span className="text-fog-100 font-display font-semibold text-sm lg:hidden">Torre Forte</span>
            <span className="hidden lg:block text-fog-100/70 text-xs font-display uppercase tracking-wider">Painel operacional</span>
          </div>
          <NotificationBell onNavigate={navigate} />
        </div>

        <main className="flex-1 overflow-y-auto">
          <NavigationProvider onNavigate={navigate}>
            {children}
          </NavigationProvider>
        </main>
      </div>
    </div>
  );
}
