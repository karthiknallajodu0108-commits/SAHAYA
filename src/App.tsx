import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { AppShell } from './layouts/AppShell';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { RequestsPage } from './pages/RequestsPage';
import { AgentsPage } from './pages/AgentsPage';
import { SupplyNetworkPage } from './pages/SupplyNetworkPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { InventoryPage } from './pages/InventoryPage';
import { FleetPage } from './pages/FleetPage';
import { LiveMapPage } from './pages/LiveMapPage';
import { RouteOptimizationPage } from './pages/RouteOptimizationPage';
import { DeliveriesPage } from './pages/DeliveriesPage';
import { WeatherPage } from './pages/WeatherPage';
import { SheltersPage } from './pages/SheltersPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { LoadingSkeleton } from './components/DataPrimitives';

function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { user, authLoading } = useWorkspace();

  if (authLoading) {
    return (
      <div className="min-h-screen resq-canvas flex items-center justify-center p-8">
        <div className="w-full max-w-lg">
          <LoadingSkeleton rows={4} />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <AppShell>{children}</AppShell>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage initialMode="login" />} />
      <Route path="/signup" element={<AuthPage initialMode="signup" />} />
      <Route path="/recover" element={<AuthPage initialMode="recover" />} />

      <Route path="/" element={<ProtectedLayout><DashboardPage /></ProtectedLayout>} />
      <Route path="/requests" element={<ProtectedLayout><RequestsPage /></ProtectedLayout>} />
      <Route path="/agents" element={<ProtectedLayout><AgentsPage /></ProtectedLayout>} />
      <Route path="/supply-network" element={<ProtectedLayout><SupplyNetworkPage /></ProtectedLayout>} />
      <Route path="/suppliers" element={<ProtectedLayout><SuppliersPage /></ProtectedLayout>} />
      <Route path="/inventory" element={<ProtectedLayout><InventoryPage /></ProtectedLayout>} />
      <Route path="/fleet" element={<ProtectedLayout><FleetPage /></ProtectedLayout>} />
      <Route path="/map" element={<ProtectedLayout><LiveMapPage /></ProtectedLayout>} />
      <Route path="/routes" element={<ProtectedLayout><RouteOptimizationPage /></ProtectedLayout>} />
      <Route path="/deliveries" element={<ProtectedLayout><DeliveriesPage /></ProtectedLayout>} />
      <Route path="/weather" element={<ProtectedLayout><WeatherPage /></ProtectedLayout>} />
      <Route path="/shelters" element={<ProtectedLayout><SheltersPage /></ProtectedLayout>} />
      <Route path="/analytics" element={<ProtectedLayout><AnalyticsPage /></ProtectedLayout>} />
      <Route path="/notifications" element={<ProtectedLayout><NotificationsPage /></ProtectedLayout>} />
      <Route path="/settings" element={<ProtectedLayout><SettingsPage /></ProtectedLayout>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <WorkspaceProvider>
        <AppRoutes />
      </WorkspaceProvider>
    </BrowserRouter>
  );
}
