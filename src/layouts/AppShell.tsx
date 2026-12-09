import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  CloudRain,
  Cpu,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Network,
  Package,
  Play,
  Route,
  Settings,
  ShieldAlert,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { ResqGridLogo } from '../components/ResqGridLogo';
import { apiRequest } from '../services/api';

interface NavGroup {
  label: string;
  items: { to: string; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Command',
    items: [
      { to: '/', label: 'Emergency Overview', icon: LayoutDashboard },
      { to: '/requests', label: 'Relief Requests', icon: ClipboardList },
      { to: '/agents', label: 'AI Agent Center', icon: Cpu },
    ],
  },
  {
    label: 'Supply Chain',
    items: [
      { to: '/supply-network', label: 'Supply Network', icon: Network },
      { to: '/suppliers', label: 'Supplier Directory', icon: Warehouse },
      { to: '/inventory', label: 'Resource Inventory', icon: Package },
    ],
  },
  {
    label: 'Fleet & Routing',
    items: [
      { to: '/fleet', label: 'Fleet Management', icon: Truck },
      { to: '/map', label: 'Live Vehicle Map', icon: MapIcon },
      { to: '/routes', label: 'Route Optimization', icon: Route },
      { to: '/deliveries', label: 'Delivery Operations', icon: Activity },
    ],
  },
  {
    label: 'Field Intelligence',
    items: [
      { to: '/weather', label: 'Weather Intelligence', icon: CloudRain },
      { to: '/shelters', label: 'Shelters & Centers', icon: Building2 },
      { to: '/analytics', label: 'Analytics & Reports', icon: BarChart3 },
    ],
  },
  {
    label: 'Workspace',
    items: [
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Emergency Overview Dashboard',
  '/requests': 'Relief Request Management',
  '/agents': 'AI Agent Center',
  '/supply-network': 'Supply Network',
  '/suppliers': 'Supplier Directory',
  '/inventory': 'Resource Inventory',
  '/fleet': 'Fleet Management',
  '/map': 'Live Vehicle Map',
  '/routes': 'Route Optimization',
  '/deliveries': 'Delivery Operations',
  '/weather': 'Weather Intelligence',
  '/shelters': 'Shelters & Relief Centers',
  '/analytics': 'Analytics & Reports',
  '/notifications': 'Notifications',
  '/settings': 'Settings',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, workspace, busyAction, toast, dismissToast, logout, runAction } = useWorkspace();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const unreadCount = workspace?.notifications.filter((n) => !n.read).length ?? 0;
  const currentTitle = ROUTE_TITLES[location.pathname] || 'Operations';

  const handleRunOrchestrator = async () => {
    await runAction(
      'orchestrator',
      () => apiRequest('/api/orchestrator/run', { method: 'POST', body: { reason: 'Header quick orchestration' } }),
      'Master Orchestrator completed multi-agent coordination.'
    );
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderNavList = (onNavigate?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary Navigation">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="px-3 mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400">
            {group.label}
          </p>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-sky-50/95 text-sky-800 border border-sky-200/70'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 border border-transparent'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.to === '/notifications' && unreadCount > 0 && (
                    <span className="font-mono text-[11px] font-semibold text-sky-700 tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen resq-canvas flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[260px] lg:fixed lg:inset-y-0 glass-sidebar z-20">
        <div className="h-16 px-5 flex items-center border-b border-slate-200/70">
          <NavLink to="/" className="focus-visible:outline-none">
            <ResqGridLogo size={30} />
          </NavLink>
        </div>

        {renderNavList()}

        <div className="p-4 border-t border-slate-200/70">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{user?.fullName}</p>
              <p className="text-[11px] text-slate-500 truncate capitalize">
                {user?.role} · {workspace?.system.mode === 'supabase_connected' ? 'Supabase' : 'Local Store'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/25 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative w-72 max-w-[82vw] bg-white h-full flex flex-col shadow-2xl z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200">
              <ResqGridLogo size={28} />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Close Navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavList(() => setMobileNavOpen(false))}
            <div className="p-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-600 truncate">{user?.email}</span>
              <button
                type="button"
                onClick={handleLogout}
                className="text-xs font-medium text-rose-600 hover:text-rose-700 whitespace-nowrap"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[260px] flex flex-col min-w-0">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-10 h-16 bg-white/80 backdrop-blur-md border-b border-slate-200/70 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open Navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 min-w-0">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap">SAHAYA</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">{currentTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleRunOrchestrator}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 transition-colors shadow-xs whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              {busyAction === 'orchestrator' ? 'Coordinating...' : 'Run Orchestrator'}
            </button>
          </div>
        </header>

        {/* Global Toast Feedback */}
        {toast && (
          <div className="px-4 sm:px-8 pt-4">
            <div
              className={`rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-3 border ${
                toast.tone === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : toast.tone === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-sky-50 border-sky-200 text-sky-900'
              }`}
              role="status"
            >
              <div className="flex items-center gap-2">
                {toast.tone === 'error' && <ShieldAlert className="w-4 h-4 shrink-0" />}
                <span>{toast.message}</span>
              </div>
              <button
                type="button"
                onClick={dismissToast}
                className="text-xs font-medium opacity-70 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-7">
          {children}
        </main>
      </div>
    </div>
  );
}
