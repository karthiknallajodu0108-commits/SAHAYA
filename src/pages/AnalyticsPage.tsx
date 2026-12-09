import { motion } from 'motion/react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  GlassPanel,
  LoadingSkeleton,
  PageHeader,
  ProvenanceLabel,
  formatDateTime,
} from '../components/DataPrimitives';

const PIE_COLORS = ['#0284C7', '#06B6D4', '#94A3B8'];

export function AnalyticsPage() {
  const { workspace, workspaceLoading } = useWorkspace();

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={6} />;
  if (!workspace) return null;

  const { analytics, optimizationResults, auditLogs } = workspace;

  const handleExportCsv = () => {
    const header = ['Order Code', 'Category', 'Quantity', 'Unit', 'Supplier', 'Destination', 'Vehicle', 'Distance (km)', 'Status'];
    const rows = workspace.orders.map((o) => [
      o.orderCode,
      o.category,
      String(o.quantity),
      o.unit,
      `"${o.supplierName}"`,
      `"${o.destinationName}"`,
      o.vehicleCode,
      String(o.route.distanceKm),
      `"${o.status}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sahaya-operations-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Analytics & Reports"
        description="Operational metrics, supply fulfillment rates, fleet utilization, optimization audit trail, and CSV export."
        provenance={<ProvenanceLabel source="database" />}
        actions={
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Orders CSV
          </button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <GlassPanel className="xl:col-span-2 p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Category Supply &amp; Allocation Coverage
          </h2>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.inventoryByCategory} margin={{ top: 8, right: 12, left: -12, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={48}
                />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #E2E8F0', fontSize: '12px' }} />
                <Bar dataKey="available" name="Available" fill="#0284C7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="reserved" name="Reserved" fill="#06B6D4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="requested" name="Requested" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassPanel>

        <GlassPanel className="p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 mb-2">Fleet Utilization</h2>
            <p className="text-xs text-slate-500">Current distribution across {analytics.totalVehicles} vehicles.</p>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.fleetUtilization}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={3}
                >
                  {analytics.fleetUtilization.map((entry, idx) => (
                    <Cell key={entry.status} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #E2E8F0', fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600 pt-2 border-t border-slate-200/70">
            {analytics.fleetUtilization.map((f, i) => (
              <span key={f.status} className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: PIE_COLORS[i] }} />
                {f.status}: {f.count}
              </span>
            ))}
          </div>
        </GlassPanel>
      </div>

      {/* Optimization Decisions & Audit History */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Optimization Decisions ({optimizationResults.length})
          </h2>
          {optimizationResults.length === 0 ? (
            <p className="text-xs text-slate-500">
              No optimization runs yet. Execute the Master Orchestrator to generate validated allocation plans.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/70 max-h-[340px] overflow-y-auto">
              {optimizationResults.slice(0, 15).map((opt) => (
                <div key={opt.id} className="py-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      Allocated {opt.allocatedQuantity}u · {opt.estimatedDistanceKm} km (~{opt.estimatedDurationMin} min)
                    </span>
                    <ProvenanceLabel source={opt.aiRecommendationUsed ? 'ai_recommendation' : 'database'} />
                  </div>
                  <p className="text-slate-600 leading-relaxed">{opt.aiRationale}</p>
                </div>
              ))}
            </div>
          )}
        </GlassPanel>

        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Audit History ({auditLogs.length})
          </h2>
          <div className="divide-y divide-slate-200/70 max-h-[340px] overflow-y-auto">
            {auditLogs.slice(0, 25).map((log) => (
              <div key={log.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-mono font-semibold text-slate-900">{log.action}</p>
                  <p className="text-slate-500 truncate">
                    {log.actorEmail} ({log.actorRole}) · {log.entityType}
                  </p>
                </div>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </GlassPanel>
      </div>
    </motion.div>
  );
}
