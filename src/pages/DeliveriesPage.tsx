import { useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  EmptyState,
  GlassPanel,
  LoadingSkeleton,
  PageHeader,
  ProvenanceLabel,
  StatusText,
  formatDateTime,
  formatShortTime,
} from '../components/DataPrimitives';
import { apiRequest } from '../services/api';
import type { OrderStatus } from '../types/resqgrid';

export function DeliveriesPage() {
  const { workspace, workspaceLoading, busyAction, runAction } = useWorkspace();
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={6} />;
  if (!workspace) return null;

  const orders = workspace.orders.filter((o) =>
    statusFilter === 'all' ? true : o.status === statusFilter
  );

  const updateStatus = (id: string, status: OrderStatus, note: string) =>
    runAction(
      `ord-${id}`,
      () => apiRequest(`/api/orders/${id}/status`, { method: 'PATCH', body: { status, note } }),
      `Order updated to ${status}.`
    );

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Delivery Operations"
        description="Track simulated relief delivery orders from atomic stock reservation and vehicle assignment through transit and completion."
        provenance={<ProvenanceLabel source="simulated" />}
        actions={
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              runAction(
                'deliv-reopt',
                () =>
                  apiRequest('/api/orchestrator/reoptimize', {
                    method: 'POST',
                    body: { reason: 'Delivery Operations reoptimization' },
                  }),
                'Reoptimized delayed orders and pending requests.'
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reoptimize Delayed Orders
          </button>
        }
      />

      {/* Status Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white/80 border border-slate-200/80 rounded-xl w-fit">
        {[
          'all',
          'Dispatched — Simulated',
          'In Transit — Simulated',
          'Delivered — Simulated',
          'Delayed',
          'Cancelled',
        ].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              statusFilter === st ? 'bg-sky-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {st === 'all' ? 'All Orders' : st}
          </button>
        ))}
      </div>

      <GlassPanel className="overflow-hidden">
        {orders.length === 0 ? (
          <EmptyState
            title="No simulated delivery orders yet"
            description="Run the Master Orchestrator or Start the Flood Emergency Simulation to reserve stock, assign vehicles, and dispatch orders."
            action={
              <button
                type="button"
                onClick={() =>
                  runAction(
                    'deliv-start',
                    () =>
                      apiRequest('/api/orchestrator/run', {
                        method: 'POST',
                        body: { reason: 'Delivery page initial dispatch' },
                      }),
                    'Initial simulated delivery orders generated.'
                  )
                }
                className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl"
              >
                Run Master Orchestrator
              </button>
            }
          />
        ) : (
          <div className="divide-y divide-slate-200/70">
            {orders.map((o) => {
              const open = expandedId === o.id;
              return (
                <div key={o.id} className="p-5 hover:bg-slate-50/50 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setExpandedId(open ? null : o.id)}
                        className="mt-0.5 text-slate-400 hover:text-slate-700"
                        aria-label="Toggle tracking timeline"
                      >
                        {open ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {o.orderCode}
                          </span>
                          <span className="text-slate-300">·</span>
                          <StatusText
                            label={o.status}
                            tone={
                              o.status === 'Delivered — Simulated'
                                ? 'success'
                                : o.status === 'Delayed' ||
                                    o.status === 'Failed' ||
                                    o.status === 'Cancelled'
                                  ? 'danger'
                                  : 'info'
                            }
                          />
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-xs text-slate-500">
                            {o.vehicleCode}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-800 mt-1">
                          {o.quantity} {o.unit} of {o.category} — {o.supplierName} &rarr;{' '}
                          {o.destinationName}
                        </p>
                        <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                          {o.route.distanceKm} km (~{o.route.durationMinutes} min) · ETA{' '}
                          {formatDateTime(o.estimatedArrival)} · Updated {formatShortTime(o.lastUpdate)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {o.status !== 'Delivered — Simulated' && o.status !== 'Cancelled' && (
                        <>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              updateStatus(
                                o.id,
                                'In Transit — Simulated',
                                'Operator confirmed simulated transit checkpoint.'
                              )
                            }
                            className="px-2.5 py-1.5 text-xs font-medium text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg"
                          >
                            In Transit
                          </button>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              updateStatus(
                                o.id,
                                'Delivered — Simulated',
                                'Operator confirmed simulated handoff at relief center.'
                              )
                            }
                            className="px-2.5 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg"
                          >
                            Delivered
                          </button>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              updateStatus(
                                o.id,
                                'Delayed',
                                'Operator logged transit delay due to flood detour.'
                              )
                            }
                            className="px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg"
                          >
                            Flag Delay
                          </button>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              updateStatus(
                                o.id,
                                'Cancelled',
                                'Order cancelled; reserved inventory and vehicle released.'
                              )
                            }
                            className="px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-3 ml-6 flex items-center gap-3">
                    <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-500 ${
                          o.status === 'Delivered — Simulated'
                            ? 'bg-emerald-600'
                            : o.status === 'Delayed' || o.status === 'Failed'
                              ? 'bg-rose-500'
                              : 'bg-sky-600'
                        }`}
                        style={{ width: `${o.progressPercent}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs text-slate-500 tabular-nums w-10 text-right">
                      {o.progressPercent}%
                    </span>
                  </div>

                  {/* Expandable Tracking Events */}
                  {open && (
                    <div className="mt-4 ml-6 pt-3 border-t border-slate-200/70 space-y-2">
                      <p className="text-xs font-semibold text-slate-700">
                        Order Tracking History ({o.route.routeLabel})
                      </p>
                      {o.trackingEvents.map((ev, i) => (
                        <div key={i} className="flex items-start justify-between gap-3 text-xs">
                          <span className="text-slate-700">
                            <strong className="font-medium text-slate-900">{ev.status}:</strong>{' '}
                            {ev.note}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                            {formatShortTime(ev.timestamp)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </GlassPanel>
    </motion.div>
  );
}
