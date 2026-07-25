import { useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import LoginPage from './pages/LoginPage';
import Layout from './components/Layout';
import { Loader2 } from 'lucide-react';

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

// Cliente pages
import ClienteDashboard from './pages/cliente/ClienteDashboard';

// Credenciado pages
import CredenciadoDashboard from './pages/credenciado/CredenciadoDashboard';
import CredenciadoServiceOrders from './pages/credenciado/CredenciadoServiceOrders';
import CredenciadoFinancial from './pages/credenciado/CredenciadoFinancial';

function AppContent() {
  const { user, profile, loading } = useAuth();
  const [activeModule, setActiveModule] = useState('dashboard');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={32} className="animate-spin text-blue-600" />
          <p className="text-gray-500 text-sm">Carregando FleetManager...</p>
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return <LoginPage />;
  }

  function renderModule() {
    if (profile?.role === 'gestor') {
      switch (activeModule) {
        case 'dashboard': return <GestorDashboard />;
        case 'clients': return <ClientsPage />;
        case 'contracts': return <ContractsPage />;
        case 'vehicles': return <VehiclesPage />;
        case 'vessels': return <VesselsPage />;
        case 'credenciados': return <CredenciadosPage />;
        case 'service-orders': return <ServiceOrdersPage />;
        case 'budgets': return <BudgetsPage />;
        case 'audit': return <AuditPage />;
        case 'fuel-supplies': return <FuelSuppliesPage />;
        case 'fuel-stations': return <FuelStationsPage />;
        case 'map': return <MapPage />;
        default: return <GestorDashboard />;
      }
    }

    if (profile?.role === 'cliente') {
      switch (activeModule) {
        case 'dashboard': return <ClienteDashboard />;
        case 'vehicles': return <VehiclesPage />;
        case 'vessels': return <VesselsPage />;
        case 'service-orders': return <ServiceOrdersPage />;
        case 'contracts': return <ContractsPage />;
        case 'fuel-supplies': return <FuelSuppliesPage />;
        default: return <ClienteDashboard />;
      }
    }

    if (profile?.role === 'credenciado') {
      switch (activeModule) {
        case 'dashboard': return <CredenciadoDashboard />;
        case 'service-orders': return <CredenciadoServiceOrders />;
        case 'budgets': return <BudgetsPage />;
        case 'financial': return <CredenciadoFinancial />;
        default: return <CredenciadoDashboard />;
      }
    }

    return <div className="p-6 text-gray-500">Perfil não reconhecido.</div>;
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
      <AppContent />
    </AuthProvider>
  );
}
