import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { isFleetModuleAllowed, useClientFleetAccess } from './hooks/useClientFleetAccess';
import LoginPage from './pages/LoginPage';
import InstitutionalPage from './pages/InstitutionalPage';
import Layout from './components/Layout';
import { Loader2 } from 'lucide-react';
import { Toaster } from './components/ui/sonner';
import { ConfirmProvider } from './components/ConfirmDialog';

// Gestor pages
import GestorDashboard from './pages/gestor/GestorDashboard';
import ClientsPage from './pages/gestor/ClientsPage';
import ContractsPage from './pages/gestor/ContractsPage';
import VehiclesPage from './pages/gestor/VehiclesPage';
import VesselsPage from './pages/gestor/VesselsPage';
import CredenciadosPage from './pages/gestor/CredenciadosPage';
import ServiceOrdersPage from './pages/gestor/ServiceOrdersPage';
import BudgetsPage from './pages/gestor/BudgetsPage';
import AuditPage from './pages/gestor/AuditPage';
import FuelSuppliesPage from './pages/gestor/FuelSuppliesPage';
import FuelStationsPage from './pages/gestor/FuelStationsPage';
import MapPage from './pages/gestor/MapPage';
import MachinesPage from './pages/gestor/MachinesPage';
import AircraftPage from './pages/gestor/AircraftPage';
import UsersPage from './pages/gestor/UsersPage';
import ReportsPage from './pages/gestor/ReportsPage';
import PreventivePlansPage from './pages/gestor/PreventivePlansPage';
import CatalogPage from './pages/gestor/CatalogPage';
import DirectOrdersPage from './pages/gestor/DirectOrdersPage';
import AgendaPage from './pages/gestor/AgendaPage';
import ExpensesPage from './pages/gestor/ExpensesPage';
import VesselInspectionsPage from './pages/gestor/VesselInspectionsPage';
import GestorFinancialPage from './pages/gestor/GestorFinancialPage';
import ProspeccaoPage from './pages/gestor/ProspeccaoPage';

// Cliente pages
import ClienteDashboard from './pages/cliente/ClienteDashboard';
import ClienteBudgetsPage from './pages/cliente/ClienteBudgetsPage';
import ClienteFinancialPage from './pages/cliente/ClienteFinancialPage';

// Credenciado pages
import CredenciadoDashboard from './pages/credenciado/CredenciadoDashboard';
import CredenciadoServiceOrders from './pages/credenciado/CredenciadoServiceOrders';
import CredenciadoFinancial from './pages/credenciado/CredenciadoFinancial';
import CredenciadoContractPage from './pages/credenciado/CredenciadoContractPage';
import { getCredenciadoViewMode } from './lib/credenciado-view-mode';

function AppContent() {
  const { user, profile, loading, verifyingLogin } = useAuth();
  const clientFleetAccess = useClientFleetAccess();
  const [activeModule, setActiveModule] = useState('dashboard');
  const [showLogin, setShowLogin] = useState(false);

  const credenciadoFinanceOnly =
    profile?.role === 'credenciado' && getCredenciadoViewMode() === 'finance';

  useEffect(() => {
    if (profile?.role !== 'cliente' || !clientFleetAccess || clientFleetAccess.loading) return;
    if (!isFleetModuleAllowed(activeModule, clientFleetAccess)) {
      setActiveModule('dashboard');
    }
  }, [profile?.role, clientFleetAccess, activeModule]);

  useEffect(() => {
    if (!credenciadoFinanceOnly) return;
    if (activeModule !== 'financial') {
      setActiveModule('financial');
    }
  }, [credenciadoFinanceOnly, activeModule]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/logo-torre-forte.png"
            alt="Torre Forte"
            className="w-14 h-14 rounded-2xl object-cover border border-accent-gray"
          />
          <Loader2 size={22} className="animate-spin text-brass-500" />
          <p className="text-ink-muted text-sm font-display">Carregando Torre Forte...</p>
        </div>
      </div>
    );
  }

  // Só entra no app depois da validação de perfil/role (evita flash do dashboard)
  if (!user || !profile || verifyingLogin) {
    if (!showLogin) {
      return <InstitutionalPage onEnter={() => setShowLogin(true)} />;
    }
    return <LoginPage onBack={() => setShowLogin(false)} />;
  }

  function renderModule() {
    if (profile?.role === 'gestor') {
      switch (activeModule) {
        case 'dashboard': return <GestorDashboard />;
        case 'clients': return <ClientsPage />;
        case 'users': return <UsersPage />;
        case 'contracts': return <ContractsPage />;
        case 'vehicles': return <VehiclesPage />;
        case 'vessels': return <VesselsPage />;
        case 'machines': return <MachinesPage />;
        case 'aircraft': return <AircraftPage />;
        case 'credenciados': return <CredenciadosPage />;
        case 'prospeccao': return <ProspeccaoPage />;
        case 'service-orders': return <ServiceOrdersPage />;
        case 'preventive-plans': return <PreventivePlansPage />;
        case 'budgets': return <BudgetsPage />;
        case 'financeiro': return <GestorFinancialPage />;
        case 'reports': return <ReportsPage />;
        case 'audit': return <AuditPage />;
        case 'fuel-supplies': return <FuelSuppliesPage />;
        case 'fuel-stations': return <FuelStationsPage />;
        case 'map': return <MapPage />;
        case 'agenda': return <AgendaPage />;
        case 'direct-orders': return <DirectOrdersPage />;
        case 'catalog': return <CatalogPage />;
        case 'expenses': return <ExpensesPage />;
        case 'vessel-inspections': return <VesselInspectionsPage />;
        default: return <GestorDashboard />;
      }
    }

    if (profile?.role === 'cliente') {
      switch (activeModule) {
        case 'dashboard': return <ClienteDashboard />;
        case 'vehicles': return <VehiclesPage />;
        case 'vessels': return <VesselsPage />;
        case 'machines': return <MachinesPage />;
        case 'aircraft': return <AircraftPage />;
        case 'service-orders': return <ServiceOrdersPage />;
        case 'preventive-plans': return <PreventivePlansPage />;
        case 'budgets': return <ClienteBudgetsPage />;
        case 'financeiro': return <ClienteFinancialPage />;
        case 'contracts': return <ContractsPage />;
        case 'fuel-supplies': return <FuelSuppliesPage />;
        default: return <ClienteDashboard />;
      }
    }

    if (profile?.role === 'credenciado') {
      if (credenciadoFinanceOnly) {
        return <CredenciadoFinancial />;
      }
      switch (activeModule) {
        case 'dashboard': return <CredenciadoDashboard />;
        case 'service-orders': return <CredenciadoServiceOrders />;
        case 'budgets': return <BudgetsPage />;
        case 'financial': return <CredenciadoFinancial />;
        case 'contracts': return <CredenciadoContractPage />;
        default: return <CredenciadoDashboard />;
      }
    }

    return <div className="p-6 text-steel-400">Perfil não reconhecido.</div>;
  }

  return (
    <Layout activeModule={activeModule} onNavigate={setActiveModule}>
      {renderModule()}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ConfirmProvider>
        <AppContent />
        <Toaster />
      </ConfirmProvider>
    </AuthProvider>
  );
}
