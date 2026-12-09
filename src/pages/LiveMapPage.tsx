import { useState } from 'react';
import { motion } from 'motion/react';
import { Play, Pause } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  GlassPanel,
  LoadingSkeleton,
  PageHeader,
  ProvenanceLabel,
  StatusText,
} from '../components/DataPrimitives';
import { LeafletLogisticsMap } from '../components/LeafletLogisticsMap';
import { apiRequest } from '../services/api';

export function LiveMapPage() {
  const { workspace, workspaceLoading, busyAction, runAction } = useWorkspace();
  const [layers, setLayers] = useState({
    centers: true,
    suppliers: true,
    vehicles: true,
    routes: true,
    hazards: true,
  });

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={6} />;
  if (!workspace) return null;

  const toggleLayer = (key: keyof typeof layers) =>
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));

  const isRunning = workspace.simulation.status === 'running';

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Live Vehicle Map"
        description="Interactive OpenStreetMap operational view of suppliers, relief centers, candidate routes, road hazards, and clearly marked simulated vehicle movement."
        provenance={<ProvenanceLabel source="simulated" />}
        actions={
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              runAction(
                'map-sim-toggle',
                () =>
                  apiRequest(isRunning ? '/api/simulation/pause' : '/api/simulation/start', {
                    method: 'POST',
                    body: isRunning ? undefined : { useSimulatedWeather: true },
                  }),
                isRunning ? 'Simulated movement paused.' : 'Simulated fleet movement started.'
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl whitespace-nowrap"
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isRunning ? 'Pause Simulation' : 'Start Simulated Movement'}
          </button>
        }
      />

      {/* Map Layer Toggles */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white/80 border border-slate-200/80 rounded-xl w-fit">
        {(
          [
            ['centers', 'Relief Centers'],
            ['suppliers', 'Suppliers'],
            ['vehicles', 'Vehicles (Simulated)'],
            ['routes', 'Candidate Routes'],
            ['hazards', 'Road Hazards'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => toggleLayer(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              layers[key] ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        <div className="xl:col-span-3">
          <LeafletLogisticsMap
            reliefCenters={workspace.reliefCenters}
            suppliers={workspace.suppliers}
            vehicles={workspace.vehicles}
            orders={workspace.orders}
            hazards={workspace.roadHazards}
            layers={layers}
            heightClass="h-[560px]"
          />
        </div>

        <GlassPanel className="p-5 flex flex-col max-h-[605px]">
          <h2 className="text-sm font-semibold text-slate-900">Simulated Fleet Telemetry</h2>
          <p className="text-[11px] text-amber-700 mt-0.5 mb-4">
            Positions advance along candidate routes during simulation ticks (not real vehicle GPS).
          </p>
          <div className="divide-y divide-slate-200/70 overflow-y-auto flex-1 pr-1">
            {workspace.vehicles.map((v) => {
              const order = workspace.orders.find((o) => o.id === v.assignedOrderId);
              return (
                <div key={v.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {v.vehicleCode}
                    </span>
                    <StatusText
                      label={v.availability.replace('_', ' ')}
                      tone={
                        v.availability === 'in_transit'
                          ? 'info'
                          : v.availability === 'available'
                            ? 'success'
                            : 'danger'
                      }
                    />
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">{v.deliveryStatus}</p>
                  <p className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                    {v.currentLat.toFixed(4)}, {v.currentLng.toFixed(4)}
                  </p>
                  {order && (
                    <div className="mt-2">
                      <div className="flex justify-between text-[11px] font-mono text-slate-500">
                        <span>{order.orderCode}</span>
                        <span>{order.progressPercent}%</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                        <div
                          className="h-full bg-sky-600 transition-all duration-500"
                          style={{ width: `${order.progressPercent}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </GlassPanel>
      </div>
    </motion.div>
  );
}
