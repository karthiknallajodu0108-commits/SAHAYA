import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Play } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  GlassPanel,
  LoadingSkeleton,
  PageHeader,
  ProvenanceLabel,
  StatusText,
} from '../components/DataPrimitives';
import { apiRequest } from '../services/api';

export function SupplyNetworkPage() {
  const { workspace, workspaceLoading, busyAction, runAction } = useWorkspace();

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={6} />;
  if (!workspace) return null;

  const { suppliers, reliefCenters, orders, analytics } = workspace;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Supply Network"
        description="End-to-end topology linking regional supply depots, active transit corridors, and flood relief centers."
        provenance={<ProvenanceLabel source="simulated" />}
        actions={
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              runAction(
                'net-orch',
                () =>
                  apiRequest('/api/orchestrator/run', {
                    method: 'POST',
                    body: { reason: 'Supply Network balance run' },
                  }),
                'Supply network allocations recalculated.'
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            Balance Network
          </button>
        }
      />

      {/* 3-Column Network Flow Topology */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <GlassPanel className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Origin Suppliers ({suppliers.length})</h2>
            <Link to="/suppliers" className="text-xs font-semibold text-sky-700">
              Manage
            </Link>
          </div>
          <div className="divide-y divide-slate-200/70">
            {suppliers.map((s) => {
              const supStock = workspace.inventory
                .filter((i) => i.supplierId === s.id)
                .reduce((acc, i) => acc + i.availableQuantity, 0);
              return (
                <div key={s.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 truncate">{s.name}</p>
                    <StatusText
                      label={s.availabilityStatus}
                      tone={
                        s.availabilityStatus === 'available'
                          ? 'success'
                          : s.availabilityStatus === 'limited'
                            ? 'warning'
                            : 'danger'
                      }
                    />
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                    {s.code} · {supStock.toLocaleString()} units available · {s.leadTimeMinutes}m lead
                  </p>
                </div>
              );
            })}
          </div>
        </GlassPanel>

        <GlassPanel className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Active Corridors ({orders.filter((o) => o.status !== 'Cancelled').length})
            </h2>
            <Link to="/deliveries" className="text-xs font-semibold text-sky-700">
              Deliveries
            </Link>
          </div>
          {orders.filter((o) => o.status !== 'Cancelled').length === 0 ? (
            <p className="text-xs text-slate-500 py-6">
              No active dispatch corridors yet. Click Balance Network or Start Simulation to allocate routes.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/70">
              {orders
                .filter((o) => o.status !== 'Cancelled')
                .slice(0, 8)
                .map((o) => (
                  <div key={o.id} className="py-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-900">{o.orderCode}</span>
                      <StatusText
                        label={o.status}
                        tone={
                          o.status === 'Delivered — Simulated'
                            ? 'success'
                            : o.status === 'Delayed' || o.status === 'Failed'
                              ? 'danger'
                              : 'info'
                        }
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-700 flex items-center gap-1 flex-wrap">
                      <span>{o.supplierName.split(' ')[0]}</span>
                      <ArrowRight className="w-3 h-3 text-sky-600" />
                      <span>{o.destinationName}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
                      {o.quantity} {o.unit} ({o.category}) · {o.vehicleCode} · {o.route.distanceKm} km
                    </p>
                  </div>
                ))}
            </div>
          )}
        </GlassPanel>

        <GlassPanel className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Relief Centers ({reliefCenters.length})
            </h2>
            <Link to="/shelters" className="text-xs font-semibold text-sky-700">
              Shelters
            </Link>
          </div>
          <div className="divide-y divide-slate-200/70">
            {reliefCenters.map((c) => {
              const reqCount = workspace.requests.filter(
                (r) => r.reliefCenterId === c.id && r.status !== 'cancelled'
              ).length;
              const occPct = Math.round((c.currentOccupancy / Math.max(1, c.capacity)) * 100);
              return (
                <div key={c.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 truncate">{c.name}</p>
                    <StatusText
                      label={c.status.replace('_', ' ')}
                      tone={
                        c.status === 'critical_need'
                          ? 'danger'
                          : c.status === 'at_capacity'
                            ? 'warning'
                            : 'success'
                      }
                    />
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                    Occupancy {c.currentOccupancy}/{c.capacity} ({occPct}%) · {reqCount} active request(s)
                  </p>
                </div>
              );
            })}
          </div>
        </GlassPanel>
      </div>

      {/* Category Balance Matrix */}
      <GlassPanel className="overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/70">
          <h2 className="text-base font-semibold text-slate-900">Category Capacity vs. Demand Matrix</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                <th className="py-3 px-6">Resource Category</th>
                <th className="py-3 px-4 text-right">Available</th>
                <th className="py-3 px-4 text-right">Reserved (Simulated)</th>
                <th className="py-3 px-4 text-right">Requested</th>
                <th className="py-3 px-6 text-right">Net Coverage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70">
              {analytics.inventoryByCategory.map((row) => {
                const net = row.available + row.reserved - row.requested;
                return (
                  <tr key={row.category} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-medium text-slate-900">{row.category}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.available.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-sky-700">
                      {row.reserved.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.requested.toLocaleString()}
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums">
                      <StatusText
                        label={net >= 0 ? `+${net.toLocaleString()} surplus` : `${net.toLocaleString()} deficit`}
                        tone={net >= 0 ? 'success' : 'danger'}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </GlassPanel>
    </motion.div>
  );
}
