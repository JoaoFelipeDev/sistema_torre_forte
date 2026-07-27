import { Anchor, Car, ClipboardList, DollarSign, FileText, Fuel, LayoutDashboard, LogOut, Map, MapPin, Scale, ShieldCheck, TrendingUp, Truck, Users, Wrench } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface SidebarProps {
  activeModule: string;
  onNavigate: (module: string) => void;
}

export default function Sidebar({ activeModule, onNavigate }: SidebarProps) {
  const { profile, signOut } = useAuth();

  const gestorNav: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
    { id: 'clients', label: 'Clientes', icon: <Users size={18} /> },
    { id: 'contracts', label: 'Contratos', icon: <FileText size={18} /> },
    { id: 'vehicles', label: 'Veículos', icon: <Car size={18} /> },
    { id: 'vessels', label: 'Embarcações', icon: <Anchor size={18} /> },
    { id: 'credenciados', label: 'Credenciados', icon: <Truck size={18} /> },
    { id: 'service-orders', label: 'Ordens de Serviço', icon: <ClipboardList size={18} /> },
    { id: 'budgets', label: 'Orçamentos', icon: <DollarSign size={18} /> },
    { id: 'fuel-supplies', label: 'Abastecimentos', icon: <Fuel size={18} /> },
    { id: 'fuel-stations', label: 'Postos', icon: <MapPin size={18} /> },
    { id: 'map', label: 'Mapa', icon: <Map size={18} /> },
    { id: 'audit', label: 'Auditoria', icon: <ShieldCheck size={18} /> },
  ];

  const clienteNav: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
    { id: 'vehicles', label: 'Veículos', icon: <Car size={18} /> },
    { id: 'vessels', label: 'Embarcações', icon: <Anchor size={18} /> },
    { id: 'service-orders', label: 'Chamados', icon: <ClipboardList size={18} /> },
    { id: 'budgets', label: 'Cotações', icon: <Scale size={18} /> },
    { id: 'contracts', label: 'Meu Contrato', icon: <FileText size={18} /> },
    { id: 'fuel-supplies', label: 'Abastecimentos', icon: <Fuel size={18} /> },
  ];

  const credenciadoNav: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
    { id: 'service-orders', label: 'Solicitações', icon: <ClipboardList size={18} /> },
    { id: 'budgets', label: 'Meus Orçamentos', icon: <DollarSign size={18} /> },
    { id: 'financial', label: 'Financeiro', icon: <TrendingUp size={18} /> },
  ];

  const navItems =
    profile?.role === 'gestor' ? gestorNav
    : profile?.role === 'cliente' ? clienteNav
    : credenciadoNav;

  const roleLabel =
    profile?.role === 'gestor' ? 'Gestor'
    : profile?.role === 'cliente' ? 'Cliente'
    : 'Credenciado';

  const roleColor =
    profile?.role === 'gestor' ? 'bg-brass-500'
    : profile?.role === 'cliente' ? 'bg-signal-green-600'
    : 'bg-steel-600';

  return (
    <div className="w-64 bg-navy-950 flex flex-col h-full flex-shrink-0 border-r border-steel-600/20">
      <div className="px-5 py-5 border-b border-steel-600/20">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-brass-500/20 border border-brass-500/40 rounded-xl flex items-center justify-center flex-shrink-0">
            <Wrench size={18} className="text-brass-500" />
          </div>
          <div>
            <p className="text-fog-100 font-display font-semibold text-sm leading-tight">Torre Forte</p>
            <p className="text-steel-600 text-xs leading-tight">Gestão de Frotas</p>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 border-b border-steel-600/20">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 ${roleColor} rounded-full flex items-center justify-center flex-shrink-0`}>
            <span className="text-white text-xs font-semibold">
              {profile?.full_name?.charAt(0)?.toUpperCase() ?? 'U'}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-fog-100 text-xs font-medium truncate">{profile?.full_name ?? 'Usuário'}</p>
            <p className="text-steel-600 text-xs">{roleLabel}</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto scrollbar-hide">
        {navItems.map((item) => (
          <button
            type="button"
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={`sidebar-item w-full text-left ${
              activeModule === item.id ? 'sidebar-item-active' : 'sidebar-item-inactive'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="px-3 py-4 border-t border-steel-600/20">
        <button type="button" onClick={signOut} className="sidebar-item sidebar-item-inactive w-full text-left">
          <LogOut size={18} />
          <span>Sair</span>
        </button>
      </div>
    </div>
  );
}
