import { useMemo, useState } from 'react';
import {
  Anchor, BarChart3, Briefcase, Calendar, Car, ChevronDown, ChevronRight, ClipboardCheck, ClipboardList, DollarSign,
  FileText, FolderOpen, Fuel, LayoutDashboard, LogOut, Map, MapPin, Megaphone, Package, Plane,
  Receipt, ShieldCheck, TrendingDown, Truck, UserCog, Users, Wrench,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useClientFleetAccess, type ClientFleetAccess } from '../hooks/useClientFleetAccess';
import { getCredenciadoViewMode } from '../lib/credenciado-view-mode';

interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface NavGroup {
  id: string;
  label: string;
  icon: React.ReactNode;
  items: NavItem[];
}

type NavEntry = NavItem | NavGroup;

function isGroup(entry: NavEntry): entry is NavGroup {
  return 'items' in entry;
}

function filterFleetNav(entries: NavEntry[], access: ClientFleetAccess | null): NavEntry[] {
  if (!access || access.loading) return entries;

  return entries
    .map((entry) => {
      if (!isGroup(entry) || entry.id !== 'frota') return entry;
      const items = entry.items.filter((item) => {
        if (item.id === 'vessels') return access.vessels;
        if (item.id === 'vehicles') return access.vehicles;
        if (item.id === 'machines') return access.machines;
        if (item.id === 'aircraft') return access.aircraft;
        return true;
      });
      return { ...entry, items };
    })
    .filter((entry) => !(isGroup(entry) && entry.id === 'frota' && entry.items.length === 0));
}

interface SidebarProps {
  activeModule: string;
  onNavigate: (module: string) => void;
}

export default function Sidebar({ activeModule, onNavigate }: SidebarProps) {
  const { profile, signOut } = useAuth();
  const clientFleetAccess = useClientFleetAccess();

  const gestorNav: NavEntry[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
    {
      id: 'cadastros',
      label: 'Cadastros',
      icon: <FolderOpen size={18} />,
      items: [
        { id: 'clients', label: 'Clientes', icon: <Users size={16} /> },
        { id: 'credenciados', label: 'Credenciados', icon: <Truck size={16} /> },
        { id: 'prospeccao', label: 'Prospecção', icon: <Megaphone size={16} /> },
        { id: 'users', label: 'Usuários', icon: <UserCog size={16} /> },
      ],
    },
    {
      id: 'frota',
      label: 'Frota',
      icon: <Car size={18} />,
      items: [
        { id: 'vessels', label: 'Embarcações', icon: <Anchor size={16} /> },
        { id: 'vehicles', label: 'Veículos', icon: <Car size={16} /> },
        { id: 'machines', label: 'Máquinas e Caminhões', icon: <Truck size={16} /> },
        { id: 'aircraft', label: 'Aeronaves', icon: <Plane size={16} /> },
      ],
    },
    { id: 'contracts', label: 'Contratos', icon: <FileText size={18} /> },
    { id: 'service-orders', label: 'Ordens de Serviço', icon: <ClipboardList size={18} /> },
    { id: 'preventive-plans', label: 'Preventiva', icon: <Wrench size={18} /> },
    { id: 'budgets', label: 'Orçamentos', icon: <DollarSign size={18} /> },
    { id: 'financeiro', label: 'Financeiro', icon: <BarChart3 size={18} /> },
    {
      id: 'meu-negocio',
      label: 'Meu Negócio',
      icon: <Briefcase size={18} />,
      items: [
        { id: 'agenda', label: 'Agenda', icon: <Calendar size={16} /> },
        { id: 'direct-orders', label: 'Pedidos Avulsos', icon: <Receipt size={16} /> },
        { id: 'catalog', label: 'Catálogo', icon: <Package size={16} /> },
        { id: 'expenses', label: 'Despesas', icon: <TrendingDown size={16} /> },
        { id: 'vessel-inspections', label: 'Checklist Embarcação', icon: <ClipboardCheck size={16} /> },
      ],
    },
    { id: 'fuel-supplies', label: 'Abastecimentos', icon: <Fuel size={18} /> },
    { id: 'fuel-stations', label: 'Postos', icon: <MapPin size={18} /> },
    { id: 'map', label: 'Mapa', icon: <Map size={18} /> },
    { id: 'reports', label: 'Relatórios', icon: <BarChart3 size={18} /> },
    { id: 'audit', label: 'Auditoria', icon: <ShieldCheck size={18} /> },
  ];

  const clienteNav: NavEntry[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
    {
      id: 'frota',
      label: 'Frota',
      icon: <Car size={18} />,
      items: [
        { id: 'vessels', label: 'Embarcações', icon: <Anchor size={16} /> },
        { id: 'vehicles', label: 'Veículos', icon: <Car size={16} /> },
        { id: 'machines', label: 'Máquinas e Caminhões', icon: <Truck size={16} /> },
        { id: 'aircraft', label: 'Aeronaves', icon: <Plane size={16} /> },
      ],
    },
    { id: 'service-orders', label: 'Chamados', icon: <ClipboardList size={18} /> },
    { id: 'preventive-plans', label: 'Preventiva', icon: <Wrench size={18} /> },
    { id: 'budgets', label: 'Cotações', icon: <DollarSign size={18} /> },
    { id: 'financeiro', label: 'Financeiro', icon: <BarChart3 size={18} /> },
    { id: 'contracts', label: 'Meu Contrato', icon: <FileText size={18} /> },
    { id: 'fuel-supplies', label: 'Abastecimentos', icon: <Fuel size={18} /> },
  ];

  const financeOnly = profile?.role === 'credenciado' && getCredenciadoViewMode() === 'finance';

  const credenciadoNav: NavItem[] = financeOnly
    ? [{ id: 'financial', label: 'Financeiro', icon: <BarChart3 size={18} /> }]
    : [
        { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
        { id: 'service-orders', label: 'Solicitações', icon: <ClipboardList size={18} /> },
        { id: 'budgets', label: 'Meus Orçamentos', icon: <DollarSign size={18} /> },
        { id: 'financial', label: 'Financeiro', icon: <BarChart3 size={18} /> },
        { id: 'contracts', label: 'Contrato', icon: <FileText size={18} /> },
      ];

  const navEntries: NavEntry[] = useMemo(() => {
    const base =
      profile?.role === 'gestor' ? gestorNav
      : profile?.role === 'cliente' ? clienteNav
      : credenciadoNav;
    return profile?.role === 'cliente' ? filterFleetNav(base, clientFleetAccess) : base;
  }, [profile?.role, clientFleetAccess, financeOnly]);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({ cadastros: true, frota: true, 'meu-negocio': true });

  function toggleGroup(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function isGroupActive(group: NavGroup) {
    return group.items.some((item) => item.id === activeModule);
  }

  const roleLabel =
    profile?.role === 'gestor' ? 'Gestor'
    : profile?.role === 'cliente' ? 'Cliente'
    : financeOnly ? 'Finanças Credenciado'
    : 'Credenciado';

  const roleColor =
    profile?.role === 'gestor' ? 'bg-brass-500'
    : profile?.role === 'cliente' ? 'bg-accent-orange'
    : 'bg-accent-purple';

  return (
    <aside className="theme-sidebar w-64 h-full flex-shrink-0 flex flex-col bg-sidebar border-r border-white/10">
      <div className="px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 bg-white border border-white/20">
            <img
              src="/logo-torre-forte.png"
              alt="Torre Forte"
              className="w-full h-full object-contain sidebar-logo-img"
            />
          </div>
          <div>
            <p className="text-[#FFFFFF] font-display font-semibold text-sm leading-tight">Torre Forte</p>
            <p className="sidebar-brand-subtitle text-xs leading-tight text-[#FFFFFF]">Gestão de Frotas</p>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 ${roleColor} rounded-full flex items-center justify-center flex-shrink-0`}>
            <span className="text-white text-xs font-semibold">
              {profile?.full_name?.charAt(0)?.toUpperCase() ?? 'U'}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-[#FFFFFF] text-xs font-semibold truncate">{profile?.full_name ?? 'Usuário'}</p>
            <p className="sidebar-user-meta text-xs text-[#FFFFFF]">{roleLabel}</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto scrollbar-hide bg-sidebar">
        {navEntries.map((entry) => {
          if (isGroup(entry)) {
            const isOpen = expanded[entry.id] ?? true;
            const groupActive = isGroupActive(entry);
            return (
              <div key={entry.id}>
                <button
                  type="button"
                  onClick={() => toggleGroup(entry.id)}
                  className={`sidebar-item w-full text-left justify-between ${
                    groupActive ? 'sidebar-item-active' : 'sidebar-item-inactive'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {entry.icon}
                    <span>{entry.label}</span>
                  </span>
                  {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
                {isOpen && (
                  <div className="ml-3 mt-0.5 space-y-0.5 border-l border-white/25 pl-2">
                    {entry.items.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => onNavigate(item.id)}
                        className={`sidebar-item w-full text-left text-sm py-2 ${
                          activeModule === item.id ? 'sidebar-item-active' : 'sidebar-item-inactive'
                        }`}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          }

          return (
            <button
              type="button"
              key={entry.id}
              onClick={() => onNavigate(entry.id)}
              className={`sidebar-item w-full text-left ${
                activeModule === entry.id ? 'sidebar-item-active' : 'sidebar-item-inactive'
              }`}
            >
              {entry.icon}
              <span>{entry.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="px-3 py-4 border-t border-white/10 bg-sidebar">
        <button type="button" onClick={signOut} className="sidebar-item sidebar-item-inactive w-full text-left">
          <LogOut size={18} />
          <span>Sair</span>
        </button>
      </div>
    </aside>
  );
}
