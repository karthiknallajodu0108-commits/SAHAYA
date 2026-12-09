import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  ErrorNotice,
  GlassPanel,
  LoadingSkeleton,
  PageHeader,
  ProvenanceLabel,
  StatusText,
  formatShortTime,
} from '../components/DataPrimitives';
import { apiRequest } from '../services/api';

const DYNAMIC_EVENTS = [
  { id: 'supplier_unavailable', label: 'Supplier Offline' },
  { id: 'vehicle_unavailable', label: 'Vehicle Fault' },
  { id: 'route_hazard', label: 'Bridge Flood Closure' },
  { id: 'increased_demand', label: 'Evacuee Demand Surge' },
  { id: 'delivery_delay', label: 'Transit Delay' },
] as const;

export function DashboardPage() {
  const { workspace, workspaceLoading, error, busyAction, refreshWorkspace, runAction } =
    useWorkspace();

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={6} />;
  if (error && !workspace) return <ErrorNotice message={error} onRetry={() => refreshWorkspace()} />;
  if (!workspace) return null;

  const { analytics, simulation, latestAgents, weatherObservations, notifications } = workspace;

  const simAction = (endpoint: string, label: string, msg: string, body?: Record<string, unknown>) =>
    runAction(
      label,
      () => apiRequest(endpoint, { method: 'POST', body }),
      msg
    );

  const metrics = [
    {
      label: 'Active Missions',
      value: analytics.activeMissions,
      sub: `${workspace.reliefCenters.length} relief centers`,
    },
    {
      label: 'Pending Relief Requests',
      value: analytics.pendingRequests,
      sub: `${analytics.totalRequests} active total`,
    },
    {
      label: 'Available Suppliers',
      value: `${analytics.availableSuppliers}/${analytics.totalSuppliers}`,
      sub: `${analytics.shortageAlerts.length} low-stock watch`,
    },
    {
      label: 'Available Vehicles',
      value: `${analytics.availableVehicles}/${analytics.totalVehicles}`,
      sub: 'Simulated GPS fleet',
    },
    {
      label: 'Resources Allocated',
      value: analytics.resourcesAllocated.toLocaleString(),
      sub: `${analytics.fulfillmentRatePct}% of ${analytics.resourcesRequested.toLocaleString()} requested`,
    },
    {
      label: 'Simulated Deliveries',
      value: analytics.deliveriesInProgress,
      sub: `${analytics.deliveriesCompleted} completed · ${analytics.deliveriesDelayed} delayed`,
    },
  ];

  const agentList = Object.entries(latestAgents);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} className="space-y-6">
      <PageHeader
        title="Emergency Overview Dashboard"
        description={workspace.missions[0]?.title || 'Multi-agent emergency relief logistics coordination.'}
        provenance={<ProvenanceLabel source="simulated" />}
        actions={
          <button
            type="button"
            onClick={() =>
              simAction(
                '/api/orchestrator/reoptimize',
                'reopt',
                'Reoptimization cycle completed across active agents.',
                { reason: 'Dashboard operator reoptimization' }
              )
            }
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reoptimize Mission
          </button>
        }
      />

      {/* Reproducible Flood Emergency Simulation Control Bar */}
      <GlassPanel className="p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200/70">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Flood Emergency Simulation Controller
              </h2>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <StatusText
                label={`State: ${simulation.status.toUpperCase()} (Tick ${simulation.tickCount})`}
                tone={
                  simulation.status === 'running'
                    ? 'info'
                    : simulation.status === 'completed'
                      ? 'success'
                      : simulation.status === 'paused'
                        ? 'warning'
                        : 'neutral'
                }
              />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Reproducible scenario with 3 relief centers, 5 suppliers, 6 vehicles, and 6 coordinated backend agents. All dispatch outcomes are clearly labeled SIMULATED.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {simulation.status === 'idle' || simulation.status === 'completed' ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  simAction(
                    '/api/simulation/start',
                    'sim-start',
                    'Flood simulation started. All 6 agents coordinated initial dispatch.',
                    { useSimulatedWeather: true }
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                Start
              </button>
            ) : null}

            {simulation.status === 'running' && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  simAction('/api/simulation/pause', 'sim-pause', 'Simulation paused.')
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-xl transition-colors whitespace-nowrap"
              >
                <Pause className="w-3.5 h-3.5" />
                Pause
              </button>
            )}

            {simulation.status === 'paused' && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  simAction('/api/simulation/resume', 'sim-resume', 'Simulation resumed.')
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                Resume
              </button>
            )}

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                simAction('/api/simulation/reset', 'sim-reset', 'Simulation scenario reset to initial seed.')
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                simAction(
                  '/api/simulation/run-again',
                  'sim-rerun',
                  'Scenario reset and new flood orchestration wave launched.'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-xl transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Run Again
            </button>
          </div>
        </div>

        {/* Dynamic Event Injection */}
        <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <Zap className="w-4 h-4 text-sky-600 shrink-0" />
            <span>Inject dynamic disruption (triggers automatic reoptimization):</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {DYNAMIC_EVENTS.map((ev) => (
              <button
                key={ev.id}
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  simAction(
                    '/api/simulation/event',
                    `ev-${ev.id}`,
                    `Dynamic event triggered: ${ev.label}. Agents reoptimized allocations.`,
                    { eventType: ev.id }
                  )
                }
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100/90 hover:bg-sky-50 hover:text-sky-800 rounded-lg transition-colors whitespace-nowrap"
              >
                {ev.label}
              </button>
            ))}
          </div>
        </div>
      </GlassPanel>

      {/* Primary KPI Strip */}
      <GlassPanel className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-slate-200/70">
        {metrics.map((m) => (
          <div key={m.label} className="p-5">
            <p className="text-xs font-medium text-slate-500">{m.label}</p>
            <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
              {m.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 truncate">{m.sub}</p>
          </div>
        ))}
      </GlassPanel>

      {/* Main Split: Allocation Analytics Chart + Weather & Shortages */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <GlassPanel className="xl:col-span-2 p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Supply Inventory vs. Relief Demand
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Available stock, reserved stock, and requested units across resource categories.
              </p>
            </div>
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800 whitespace-nowrap"
            >
              Full Analytics <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.inventoryByCategory}
                margin={{ top: 8, right: 12, left: -10, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={48}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    backgroundColor: 'rgba(255,255,255,0.96)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="available" name="Available Stock" fill="#0284C7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="reserved" name="Reserved (Simulated)" fill="#06B6D4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="requested" name="Requested Demand" fill="#94A3B8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassPanel>

        {/* Weather Risk & Shortage Alerts */}
        <GlassPanel className="p-6 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-slate-900">Weather Risk Indicators</h2>
              <Link to="/weather" className="text-xs font-semibold text-sky-700 hover:text-sky-800">
                Details
              </Link>
            </div>
            {weatherObservations.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Run the Weather Agent or Start Simulation to fetch Open-Meteo or simulated weather observations.
              </p>
            ) : (
              <div className="divide-y divide-slate-200/70">
                {weatherObservations.map((w) => (
                  <div key={w.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {w.reliefCenterName}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {w.precipitationMm} mm/h · Wind {w.windSpeedKmh} km/h ·{' '}
                        {w.dataSource === 'open_meteo_live' ? 'Live' : 'SIMULATED'}
                      </p>
                    </div>
                    <StatusText
                      label={w.riskLevel.toUpperCase()}
                      tone={
                        w.riskLevel === 'high'
                          ? 'danger'
                          : w.riskLevel === 'moderate'
                            ? 'warning'
                            : 'success'
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200/70">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-sm font-semibold text-slate-900">Shortage Alerts</h3>
              <Link to="/inventory" className="text-xs font-semibold text-sky-700 hover:text-sky-800">
                Inventory
              </Link>
            </div>
            {analytics.shortageAlerts.length === 0 ? (
              <p className="text-xs text-emerald-700">All tracked categories above reorder thresholds.</p>
            ) : (
              <div className="space-y-2">
                {analytics.shortageAlerts.slice(0, 4).map((s) => (
                  <div key={s.inventoryId} className="flex items-start justify-between gap-2 text-xs">
                    <div className="flex items-start gap-1.5 min-w-0">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span className="text-slate-700 truncate">
                        {s.category} · {s.supplierName}
                      </span>
                    </div>
                    <span className="font-mono text-amber-700 tabular-nums shrink-0">
                      {s.availableQuantity} left
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </GlassPanel>
      </div>

      {/* Bottom Split: Agent Execution Status & Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <GlassPanel className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Multi-Agent Execution Status</h2>
            <Link to="/agents" className="text-xs font-semibold text-sky-700 hover:text-sky-800">
              Open Agent Center
            </Link>
          </div>
          <div className="divide-y divide-slate-200/70">
            {agentList.map(([name, run]) => (
              <div key={name} className="py-2.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{name}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {run ? run.currentTask : 'Standing by for orchestration trigger'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <StatusText
                    label={run ? run.status : 'Idle'}
                    tone={
                      run?.status === 'Completed'
                        ? 'success'
                        : run?.status === 'Failed'
                          ? 'danger'
                          : run?.status === 'Running'
                            ? 'info'
                            : 'neutral'
                    }
                  />
                  <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {run ? `${run.durationMs}ms · ${formatShortTime(run.completedAt)}` : '—'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </GlassPanel>

        <GlassPanel className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Operational Activity</h2>
            <Link to="/notifications" className="text-xs font-semibold text-sky-700 hover:text-sky-800">
              All Alerts
            </Link>
          </div>
          <div className="divide-y divide-slate-200/70">
            {notifications.slice(0, 7).map((item) => (
              <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{item.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{item.message}</p>
                </div>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                  {formatShortTime(item.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </GlassPanel>
      </div>
    </motion.div>
  );
}
