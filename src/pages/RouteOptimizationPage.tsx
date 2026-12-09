import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, Navigation, Plus } from 'lucide-react';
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
import type { CandidateRoute } from '../types/resqgrid';

export function RouteOptimizationPage() {
  const { workspace, workspaceLoading, busyAction, runAction, notify } = useWorkspace();

  const [supplierId, setSupplierId] = useState('');
  const [centerId, setCenterId] = useState('');
  const [calculatedRoutes, setCalculatedRoutes] = useState<CandidateRoute[]>([]);
  const [osrmError, setOsrmError] = useState<string | null>(null);

  const [hazardTitle, setHazardTitle] = useState('');
  const [hazardType, setHazardType] = useState<'flooded_road' | 'bridge_closure' | 'debris' | 'landslide' | 'power_line'>('flooded_road');
  const [hazardSeverity, setHazardSeverity] = useState<'high' | 'medium' | 'low'>('high');
  const [hazardLat, setHazardLat] = useState('16.5220');
  const [hazardLng, setHazardLng] = useState('80.6280');
  const [hazardRadius, setHazardRadius] = useState('600');
  const [hazardDesc, setHazardDesc] = useState('');

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={6} />;
  if (!workspace) return null;

  const activeSupplierId = supplierId || workspace.suppliers[0]?.id || '';
  const activeCenterId = centerId || workspace.reliefCenters[0]?.id || '';

  const handleCalculateRoutes = async () => {
    const sup = workspace.suppliers.find((s) => s.id === activeSupplierId);
    const center = workspace.reliefCenters.find((c) => c.id === activeCenterId);
    if (!sup || !center) return;

    const result = await runAction(
      'calc-route',
      () =>
        apiRequest<{ routes: CandidateRoute[]; osrmError: string | null }>('/api/routes/calculate', {
          method: 'POST',
          body: {
            originLat: sup.lat,
            originLng: sup.lng,
            destinationLat: center.lat,
            destinationLng: center.lng,
          },
        })
    );

    if (result) {
      setCalculatedRoutes(result.routes);
      setOsrmError(result.osrmError);
      notify(
        result.osrmError
          ? 'OSRM unavailable — showing simulated fallback corridor.'
          : `Calculated ${result.routes.length} candidate route(s) via OSRM.`,
        result.osrmError ? 'info' : 'success'
      );
    }
  };

  const handleAddHazard = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      'add-hazard',
      () =>
        apiRequest('/api/hazards', {
          method: 'POST',
          body: {
            title: hazardTitle,
            hazardType,
            severity: hazardSeverity,
            lat: Number(hazardLat),
            lng: Number(hazardLng),
            radiusMeters: Number(hazardRadius),
            description: hazardDesc,
          },
        }),
      'Road hazard recorded for route evaluation.'
    );
    if (res) {
      setHazardTitle('');
      setHazardDesc('');
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Route Optimization"
        description="Evaluate OSRM candidate routes from suppliers to relief centers against logged road hazards and manual closures. Candidate routes are not guaranteed safe."
        provenance={
          <ProvenanceLabel
            source={
              calculatedRoutes[0]?.source === 'osrm_live'
                ? 'osrm_live'
                : calculatedRoutes.length > 0
                  ? 'osrm_fallback_simulated'
                  : 'live_api'
            }
          />
        }
      />

      {/* OSRM Route Calculator */}
      <GlassPanel className="p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Origin Supplier</label>
            <select
              value={activeSupplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            >
              {workspace.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Destination Relief Center
            </label>
            <select
              value={activeCenterId}
              onChange={(e) => setCenterId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            >
              {workspace.reliefCenters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleCalculateRoutes}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl whitespace-nowrap"
          >
            <Navigation className="w-3.5 h-3.5" />
            {busyAction === 'calc-route' ? 'Calculating OSRM...' : 'Calculate Candidate Routes'}
          </button>
        </div>

        {osrmError && (
          <p className="text-xs text-amber-700">
            OSRM routing API notice: {osrmError}. Displaying clearly labeled simulated fallback geometry.
          </p>
        )}

        {calculatedRoutes.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-200/70">
            {calculatedRoutes.map((route) => (
              <div key={route.id} className="p-4 rounded-xl bg-slate-50/90 border border-slate-200/70">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900">{route.routeLabel}</p>
                  <ProvenanceLabel source={route.source} />
                </div>
                <p className="mt-2 font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {route.distanceKm} km · ~{route.durationMinutes} min
                </p>
                {route.hazardWarnings.length > 0 ? (
                  <div className="mt-2 space-y-1 text-xs text-rose-700">
                    {route.hazardWarnings.map((w, idx) => (
                      <p key={idx} className="flex items-start gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-emerald-700">
                    No intersections with currently logged hazards.
                  </p>
                )}
                <p className="mt-2 text-[11px] text-slate-500">{route.disclaimer}</p>
              </div>
            ))}
          </div>
        )}
      </GlassPanel>

      {/* Map + Manual Hazard Logger */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <LeafletLogisticsMap
            reliefCenters={workspace.reliefCenters}
            suppliers={workspace.suppliers}
            vehicles={workspace.vehicles}
            orders={workspace.orders}
            hazards={workspace.roadHazards}
            extraRoutes={calculatedRoutes}
            heightClass="h-[460px]"
            onSelectCoordinates={(lt, ln) => {
              setHazardLat(String(lt));
              setHazardLng(String(ln));
            }}
          />
          <p className="mt-2 text-xs text-slate-500">
            Tip: Click anywhere on the map to pre-fill latitude and longitude for a manual road hazard closure.
          </p>
        </div>

        <GlassPanel className="p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Log Road Hazard or Closure</h2>
            <form onSubmit={handleAddHazard} className="mt-3 space-y-3">
              <input
                required
                placeholder="Hazard title (e.g. Prakasam Barrage Flood Closure)"
                value={hazardTitle}
                onChange={(e) => setHazardTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={hazardType}
                  onChange={(e) => setHazardType(e.target.value as typeof hazardType)}
                  className="px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                >
                  <option value="flooded_road">Flooded Road</option>
                  <option value="bridge_closure">Bridge Closure</option>
                  <option value="debris">Debris</option>
                  <option value="landslide">Landslide</option>
                  <option value="power_line">Downed Power Line</option>
                </select>
                <select
                  value={hazardSeverity}
                  onChange={(e) => setHazardSeverity(e.target.value as typeof hazardSeverity)}
                  className="px-2.5 py-2 text-xs rounded-xl border border-slate-200 bg-white"
                >
                  <option value="high">High Severity</option>
                  <option value="medium">Medium Severity</option>
                  <option value="low">Low Severity</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  required
                  type="number"
                  step="any"
                  value={hazardLat}
                  onChange={(e) => setHazardLat(e.target.value)}
                  placeholder="Lat"
                  className="px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-200 bg-white"
                />
                <input
                  required
                  type="number"
                  step="any"
                  value={hazardLng}
                  onChange={(e) => setHazardLng(e.target.value)}
                  placeholder="Lng"
                  className="px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-200 bg-white"
                />
                <input
                  required
                  type="number"
                  min={50}
                  value={hazardRadius}
                  onChange={(e) => setHazardRadius(e.target.value)}
                  placeholder="Radius m"
                  className="px-2.5 py-2 text-xs font-mono rounded-xl border border-slate-200 bg-white"
                />
              </div>
              <input
                required
                placeholder="Brief field observation note"
                value={hazardDesc}
                onChange={(e) => setHazardDesc(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white"
              />
              <button
                type="submit"
                disabled={busyAction !== null}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Road Hazard
              </button>
            </form>
          </div>

          <div className="pt-4 border-t border-slate-200/70">
            <h3 className="text-xs font-semibold text-slate-700 mb-2">
              Recorded Hazards ({workspace.roadHazards.length})
            </h3>
            <div className="divide-y divide-slate-200/70 max-h-[210px] overflow-y-auto">
              {workspace.roadHazards.map((h) => (
                <div key={h.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{h.title}</p>
                    <StatusText
                      label={`${h.severity.toUpperCase()} · ${h.active ? 'Active' : 'Cleared'}`}
                      tone={h.active ? 'danger' : 'neutral'}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        `toggle-h-${h.id}`,
                        () => apiRequest(`/api/hazards/${h.id}/toggle`, { method: 'PATCH' }),
                        `Updated hazard "${h.title}".`
                      )
                    }
                    className="text-xs font-semibold text-sky-700 hover:text-sky-800 shrink-0"
                  >
                    {h.active ? 'Clear' : 'Reactivate'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </GlassPanel>
      </div>
    </motion.div>
  );
}
