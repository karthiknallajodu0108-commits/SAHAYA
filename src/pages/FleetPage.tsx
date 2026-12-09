import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Plus } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  GlassPanel,
  LoadingSkeleton,
  PageHeader,
  ProvenanceLabel,
  StatusText,
  formatShortTime,
} from '../components/DataPrimitives';
import { apiRequest } from '../services/api';
import type { VehicleType } from '../types/resqgrid';

const VEHICLE_TYPES: VehicleType[] = [
  'High-Clearance 4x4 Truck',
  'Refrigerated Medical Van',
  'Heavy Cargo Carrier',
  'Utility Relief Van',
  'Amphibious Rescue Truck',
  'Rapid Response SUV',
];

export function FleetPage() {
  const { workspace, workspaceLoading, busyAction, runAction } = useWorkspace();
  const [showAdd, setShowAdd] = useState(false);
  const [vehicleCode, setVehicleCode] = useState('');
  const [name, setName] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('High-Clearance 4x4 Truck');
  const [capacityUnits, setCapacityUnits] = useState('500');
  const [maxPayloadKg, setMaxPayloadKg] = useState('3800');
  const [baseLocation, setBaseLocation] = useState('Vijayawada Central Staging');
  const [currentLat, setCurrentLat] = useState('16.5062');
  const [currentLng, setCurrentLng] = useState('80.6480');

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={5} />;
  if (!workspace) return null;

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      'add-veh',
      () =>
        apiRequest('/api/vehicles', {
          method: 'POST',
          body: {
            vehicleCode,
            name,
            vehicleType,
            capacityUnits: Number(capacityUnits),
            maxPayloadKg: Number(maxPayloadKg),
            baseLocation,
            currentLat: Number(currentLat),
            currentLng: Number(currentLng),
          },
        }),
      `Registered vehicle ${vehicleCode.toUpperCase()}.`
    );
    if (res) {
      setVehicleCode('');
      setName('');
      setShowAdd(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Fleet Management"
        description="Register relief vehicles, verify payload capacities, inspect simulated coordinates, and prevent duplicate mission assignments."
        provenance={<ProvenanceLabel source="simulated" />}
        actions={
          <button
            type="button"
            onClick={() => setShowAdd((p) => !p)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showAdd ? 'Close Form' : 'Register Vehicle'}
          </button>
        }
      />

      {showAdd && (
        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Register Relief Fleet Vehicle</h2>
          <form onSubmit={handleRegister} className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <input
              required
              placeholder="Vehicle ID (e.g. SH-TRK-07)"
              value={vehicleCode}
              onChange={(e) => setVehicleCode(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              placeholder="Vehicle name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            />
            <select
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value as VehicleType)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            >
              {VEHICLE_TYPES.map((vt) => (
                <option key={vt} value={vt}>
                  {vt}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Staging location"
              value={baseLocation}
              onChange={(e) => setBaseLocation(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              type="number"
              min={10}
              placeholder="Capacity (units)"
              value={capacityUnits}
              onChange={(e) => setCapacityUnits(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              type="number"
              min={100}
              placeholder="Max payload (kg)"
              value={maxPayloadKg}
              onChange={(e) => setMaxPayloadKg(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              type="number"
              step="any"
              placeholder="Latitude"
              value={currentLat}
              onChange={(e) => setCurrentLat(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              type="number"
              step="any"
              placeholder="Longitude"
              value={currentLng}
              onChange={(e) => setCurrentLng(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <div className="md:col-span-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="px-5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl"
              >
                Register Vehicle
              </button>
            </div>
          </form>
        </GlassPanel>
      )}

      <GlassPanel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                <th className="py-3.5 px-5">Vehicle</th>
                <th className="py-3.5 px-4">Type</th>
                <th className="py-3.5 px-4 text-right">Capacity / Payload</th>
                <th className="py-3.5 px-4">Simulated Position</th>
                <th className="py-3.5 px-4">Delivery Status</th>
                <th className="py-3.5 px-4">Availability</th>
                <th className="py-3.5 px-5 text-right">Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70">
              {workspace.vehicles.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-5">
                    <p className="font-mono font-semibold text-slate-900">{v.vehicleCode}</p>
                    <p className="text-xs text-slate-500">{v.name}</p>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700">{v.vehicleType}</td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                    <span className="font-semibold text-slate-900">{v.capacityUnits}u</span>
                    <span className="text-slate-400"> / {v.maxPayloadKg.toLocaleString()} kg</span>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-600">
                    {v.currentLat.toFixed(4)}, {v.currentLng.toFixed(4)}
                    <p className="text-[11px] text-amber-700 font-sans">
                      Simulated GPS · Fuel {v.fuelPercent}%
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700">
                    {v.deliveryStatus}
                    <p className="text-[11px] font-mono text-slate-400">
                      Updated {formatShortTime(v.lastUpdated)}
                    </p>
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusText
                      label={v.availability.replace('_', ' ')}
                      tone={
                        v.availability === 'available'
                          ? 'success'
                          : v.availability === 'in_transit' || v.availability === 'assigned'
                            ? 'info'
                            : 'danger'
                      }
                    />
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    {v.assignedOrderId ? (
                      <span className="text-xs font-mono text-sky-700">Locked on Order</span>
                    ) : (
                      <select
                        aria-label={`Availability for ${v.vehicleCode}`}
                        value={v.availability}
                        disabled={busyAction !== null}
                        onChange={(e) =>
                          runAction(
                            `veh-avail-${v.id}`,
                            () =>
                              apiRequest(`/api/vehicles/${v.id}/availability`, {
                                method: 'PATCH',
                                body: { availability: e.target.value },
                              }),
                            `${v.vehicleCode} set to ${e.target.value}.`
                          )
                        }
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
                      >
                        <option value="available">Available</option>
                        <option value="maintenance">Maintenance</option>
                        <option value="unavailable">Unavailable</option>
                      </select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassPanel>
    </motion.div>
  );
}
