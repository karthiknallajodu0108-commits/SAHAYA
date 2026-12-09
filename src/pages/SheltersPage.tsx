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

export function SheltersPage() {
  const { workspace, workspaceLoading, busyAction, runAction } = useWorkspace();
  const [showAddCenter, setShowAddCenter] = useState(false);
  const [showAddSos, setShowAddSos] = useState(false);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState('16.5120');
  const [lng, setLng] = useState('80.6420');
  const [capacity, setCapacity] = useState('400');
  const [currentOccupancy, setCurrentOccupancy] = useState('120');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('+91-866-255-0190');
  const [elevationMeters, setElevationMeters] = useState('18');

  const [callerName, setCallerName] = useState('');
  const [locationText, setLocationText] = useState('');
  const [peopleAffected, setPeopleAffected] = useState('12');
  const [urgency, setUrgency] = useState<'critical' | 'high' | 'medium' | 'low'>('high');
  const [description, setDescription] = useState('');

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={6} />;
  if (!workspace) return null;

  const handleAddCenter = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      'add-center',
      () =>
        apiRequest('/api/relief-centers', {
          method: 'POST',
          body: {
            name,
            code: code.toUpperCase(),
            address,
            lat: Number(lat),
            lng: Number(lng),
            capacity: Number(capacity),
            currentOccupancy: Number(currentOccupancy),
            contactName,
            contactPhone,
            elevationMeters: Number(elevationMeters),
          },
        }),
      `Added relief center "${name}".`
    );
    if (res) {
      setName('');
      setCode('');
      setAddress('');
      setContactName('');
      setShowAddCenter(false);
    }
  };

  const handleAddSos = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      'add-sos',
      () =>
        apiRequest('/api/sos', {
          method: 'POST',
          body: {
            callerName,
            locationText,
            lat: 16.532,
            lng: 80.639,
            peopleAffected: Number(peopleAffected),
            urgency,
            description,
          },
        }),
      'SOS intake recorded.'
    );
    if (res) {
      setCallerName('');
      setLocationText('');
      setDescription('');
      setShowAddSos(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Shelters & Relief Centers"
        description="Coordinate evacuation hub occupancy, shelter power and water status, field volunteers, and incoming SOS triage reports."
        provenance={<ProvenanceLabel source="simulated" />}
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowAddSos((p) => !p)}
              className="px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-xl whitespace-nowrap"
            >
              {showAddSos ? 'Close SOS Form' : 'Log SOS Report'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddCenter((p) => !p)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {showAddCenter ? 'Close Center Form' : 'Add Relief Center'}
            </button>
          </>
        }
      />

      {showAddCenter && (
        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Register Relief Center</h2>
          <form onSubmit={handleAddCenter} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input required placeholder="Center name" value={name} onChange={(e) => setName(e.target.value)} className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white" />
            <input required placeholder="Code (e.g. RC-SOUTH)" value={code} onChange={(e) => setCode(e.target.value)} className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white" />
            <input required placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white" />
            <input required type="number" step="any" placeholder="Latitude" value={lat} onChange={(e) => setLat(e.target.value)} className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white" />
            <input required type="number" step="any" placeholder="Longitude" value={lng} onChange={(e) => setLng(e.target.value)} className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white" />
            <input required type="number" min={10} placeholder="Capacity" value={capacity} onChange={(e) => setCapacity(e.target.value)} className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white" />
            <input required type="number" min={0} placeholder="Occupancy" value={currentOccupancy} onChange={(e) => setCurrentOccupancy(e.target.value)} className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white" />
            <input required placeholder="Site coordinator" value={contactName} onChange={(e) => setContactName(e.target.value)} className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white" />
            <input required type="number" step="0.1" placeholder="Elevation (m)" value={elevationMeters} onChange={(e) => setElevationMeters(e.target.value)} className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white" />
            <div className="md:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddCenter(false)} className="px-4 py-2 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" disabled={busyAction !== null} className="px-5 py-2 text-xs font-semibold text-white bg-sky-600 rounded-xl">Save Center</button>
            </div>
          </form>
        </GlassPanel>
      )}

      {showAddSos && (
        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Log Emergency SOS Intake</h2>
          <form onSubmit={handleAddSos} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input required placeholder="Caller / community lead" value={callerName} onChange={(e) => setCallerName(e.target.value)} className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white" />
            <input required placeholder="Location landmark" value={locationText} onChange={(e) => setLocationText(e.target.value)} className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white" />
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" min={1} placeholder="People" value={peopleAffected} onChange={(e) => setPeopleAffected(e.target.value)} className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white" />
              <select value={urgency} onChange={(e) => setUrgency(e.target.value as typeof urgency)} className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white">
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <input required placeholder="Situation summary" value={description} onChange={(e) => setDescription(e.target.value)} className="md:col-span-3 px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white" />
            <div className="md:col-span-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddSos(false)} className="px-4 py-2 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" disabled={busyAction !== null} className="px-5 py-2 text-xs font-semibold text-white bg-rose-600 rounded-xl">Record SOS</button>
            </div>
          </form>
        </GlassPanel>
      )}

      {/* Relief Centers Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {workspace.reliefCenters.map((c) => {
          const pct = Math.min(100, Math.round((c.currentOccupancy / Math.max(1, c.capacity)) * 100));
          return (
            <GlassPanel key={c.id} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-sky-700 font-semibold">{c.code}</p>
                  <h2 className="text-base font-semibold text-slate-900 mt-0.5">{c.name}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">{c.address}</p>
                </div>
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

              <div className="mt-4">
                <div className="flex justify-between text-xs font-mono tabular-nums text-slate-600">
                  <span>Occupancy: {c.currentOccupancy} / {c.capacity}</span>
                  <span>{pct}%</span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                  <div
                    className={`h-full ${pct >= 85 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-sky-600'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200/70 flex items-center justify-between text-xs text-slate-500">
                <span>Lead: {c.contactName}</span>
                <span className="font-mono tabular-nums">Elev {c.elevationMeters}m</span>
              </div>
            </GlassPanel>
          );
        })}
      </div>

      {/* Shelters & SOS Split */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Active Evacuation Shelters</h2>
          <div className="divide-y divide-slate-200/70">
            {workspace.shelters.map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{s.name}</p>
                  <p className="text-xs text-slate-500">
                    {s.zone} · Medical staff on-site: {s.medicalStaffOnSite}
                  </p>
                </div>
                <div className="text-right font-mono text-xs tabular-nums">
                  <p className="font-semibold text-slate-900">
                    {s.occupants} / {s.capacity}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Power: {s.powerStatus} · Water: {s.waterStatus}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <h3 className="text-sm font-semibold text-slate-900 mt-6 mb-3 pt-4 border-t border-slate-200/70">
            Field Volunteers ({workspace.volunteers.length})
          </h3>
          <div className="divide-y divide-slate-200/70">
            {workspace.volunteers.map((v) => (
              <div key={v.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-semibold text-slate-900">{v.fullName}</p>
                  <p className="text-slate-500">
                    {v.specialty} · {v.assignedCenterName}
                  </p>
                </div>
                <StatusText label={v.status} tone={v.status === 'active' ? 'success' : 'neutral'} />
              </div>
            ))}
          </div>
        </GlassPanel>

        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            SOS Emergency Intake Queue ({workspace.sosRequests.length})
          </h2>
          <div className="divide-y divide-slate-200/70">
            {workspace.sosRequests.map((sos) => (
              <div key={sos.id} className="py-3.5 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {sos.callerName} · {sos.peopleAffected} people
                    </p>
                    <p className="text-xs text-slate-500">{sos.locationText}</p>
                  </div>
                  <StatusText
                    label={sos.urgency.toUpperCase()}
                    tone={sos.urgency === 'critical' ? 'danger' : 'warning'}
                  />
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{sos.description}</p>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-[11px] text-slate-400">
                    Logged {formatShortTime(sos.createdAt)} · Status: {sos.status}
                  </span>
                  <select
                    aria-label={`Triage status for ${sos.callerName}`}
                    value={sos.status}
                    onChange={(e) =>
                      runAction(
                        `sos-${sos.id}`,
                        () =>
                          apiRequest(`/api/sos/${sos.id}/status`, {
                            method: 'PATCH',
                            body: { status: e.target.value },
                          }),
                        'SOS triage status updated.'
                      )
                    }
                    className="px-2 py-1 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="open">Open</option>
                    <option value="triaged">Triaged</option>
                    <option value="linked_to_request">Linked to Request</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        </GlassPanel>
      </div>
    </motion.div>
  );
}
