import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { MapPin, Play, Plus, Search, XCircle } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  EmptyState,
  GlassPanel,
  LoadingSkeleton,
  PageHeader,
  ProvenanceLabel,
  StatusText,
  formatDateTime,
} from '../components/DataPrimitives';
import { apiRequest } from '../services/api';
import {
  RESOURCE_CATEGORIES,
  type PriorityLevel,
  type ResourceCategory,
  type SupplyRequest,
} from '../types/resqgrid';

export function RequestsPage() {
  const { workspace, workspaceLoading, busyAction, runAction, notify } = useWorkspace();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [emergencyType, setEmergencyType] = useState('Severe Flooding');
  const [reliefCenterId, setReliefCenterId] = useState('');
  const [location, setLocation] = useState('');
  const [lat, setLat] = useState('16.5418');
  const [lng, setLng] = useState('80.6425');
  const [priority, setPriority] = useState<PriorityLevel>('high');
  const [category, setCategory] = useState<ResourceCategory>('Drinking water');
  const [requiredQuantity, setRequiredQuantity] = useState('250');
  const [deadline, setDeadline] = useState(
    new Date(Date.now() + 4 * 3600_000).toISOString().slice(0, 16)
  );
  const [instructions, setInstructions] = useState('');

  const requests = workspace?.requests ?? [];
  const reliefCenters = workspace?.reliefCenters ?? [];

  const filtered = useMemo(() => {
    return requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          r.title.toLowerCase().includes(q) ||
          r.reliefCenterName.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [requests, statusFilter, search]);

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={6} />;
  if (!workspace) return null;

  const handleSelectCenter = (id: string) => {
    setReliefCenterId(id);
    const found = reliefCenters.find((c) => c.id === id);
    if (found) {
      setLocation(found.address);
      setLat(String(found.lat));
      setLng(String(found.lng));
    }
  };

  const handleGeocode = async () => {
    if (!location.trim()) return;
    try {
      const res = await apiRequest<{ lat: number; lng: number; displayName: string }>(
        `/api/geocode?q=${encodeURIComponent(location)}`
      );
      setLat(String(res.lat));
      setLng(String(res.lng));
      notify(`Geocoded via Nominatim: ${res.displayName.slice(0, 70)}`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Geocoding lookup failed', 'error');
    }
  };

  const handleCreateOrUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCenterId = reliefCenterId || reliefCenters[0]?.id;
    if (!targetCenterId) return;

    if (editingId) {
      await runAction(
        'edit-req',
        () =>
          apiRequest(`/api/requests/${editingId}`, {
            method: 'PATCH',
            body: {
              title,
              priority,
              requiredQuantity: Number(requiredQuantity),
              deadline: new Date(deadline).toISOString(),
              instructions,
            },
          }),
        'Relief request updated.'
      );
      setEditingId(null);
      setShowCreate(false);
    } else {
      await runAction(
        'create-req',
        () =>
          apiRequest('/api/requests', {
            method: 'POST',
            body: {
              title,
              emergencyType,
              reliefCenterId: targetCenterId,
              location,
              lat: Number(lat),
              lng: Number(lng),
              priority,
              category,
              requiredQuantity: Number(requiredQuantity),
              deadline: new Date(deadline).toISOString(),
              instructions,
            },
          }),
        'Emergency relief request submitted.'
      );
      setTitle('');
      setInstructions('');
      setShowCreate(false);
    }
  };

  const openEdit = (r: SupplyRequest) => {
    setEditingId(r.id);
    setTitle(r.title);
    setEmergencyType(r.emergencyType);
    setReliefCenterId(r.reliefCenterId);
    setLocation(r.location);
    setLat(String(r.lat));
    setLng(String(r.lng));
    setPriority(r.priority);
    setCategory(r.category);
    setRequiredQuantity(String(r.requiredQuantity));
    setDeadline(r.deadline.slice(0, 16));
    setInstructions(r.instructions);
    setShowCreate(true);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Relief Request Management"
        description="Submit, prioritize, edit, orchestrate, and track emergency relief supply requests across relief centers."
        provenance={<ProvenanceLabel source="database" />}
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              if (!reliefCenterId && reliefCenters[0]) handleSelectCenter(reliefCenters[0].id);
              setShowCreate((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showCreate ? 'Close Form' : 'New Relief Request'}
          </button>
        }
      />

      {showCreate && (
        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            {editingId ? 'Edit Relief Request' : 'Create Emergency Relief Request'}
          </h2>
          <form onSubmit={handleCreateOrUpdate} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Request title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Urgent Potable Water Resupply — Ajit Singh Nagar Hub"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Emergency type</label>
              <input
                required
                value={emergencyType}
                onChange={(e) => setEmergencyType(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Relief center</label>
              <select
                value={reliefCenterId || reliefCenters[0]?.id || ''}
                disabled={Boolean(editingId)}
                onChange={(e) => handleSelectCenter(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
              >
                {reliefCenters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Resource category</label>
              <select
                value={category}
                disabled={Boolean(editingId)}
                onChange={(e) => setCategory(e.target.value as ResourceCategory)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
              >
                {RESOURCE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Required quantity</label>
              <input
                type="number"
                min={1}
                required
                value={requiredQuantity}
                onChange={(e) => setRequiredQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Delivery deadline</label>
              <input
                type="datetime-local"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Location address</label>
              <div className="flex gap-2">
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Address for geocoding"
                  className="flex-1 min-w-0 px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={handleGeocode}
                  title="Geocode via Nominatim"
                  className="px-2.5 py-2 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-xl hover:bg-sky-100 shrink-0"
                >
                  <MapPin className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Latitude</label>
              <input
                type="number"
                step="any"
                required
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Longitude</label>
              <input
                type="number"
                step="any"
                required
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
              />
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Additional field instructions
              </label>
              <input
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Loading bay restrictions, cold-chain handoff contact, elevation guidance..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              />
            </div>

            <div className="md:col-span-2 lg:col-span-3 flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="px-5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
              >
                {editingId ? 'Save Changes' : 'Submit Request'}
              </button>
            </div>
          </form>
        </GlassPanel>
      )}

      {/* Filters */}
      <GlassPanel className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by request title, center, or category..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-sky-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
          {['all', 'pending', 'in_transit', 'delayed', 'fulfilled', 'cancelled'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors capitalize whitespace-nowrap ${
                statusFilter === s
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {s.replace('_', ' ')}
            </button>
          ))}
        </div>
      </GlassPanel>

      {/* Requests Table */}
      <GlassPanel className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="No matching relief requests"
            description="Create a new relief request or clear your active filter to view all queued requests."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                  <th className="py-3.5 px-5">Request &amp; Center</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Priority</th>
                  <th className="py-3.5 px-4 text-right">Allocated / Required</th>
                  <th className="py-3.5 px-4">Deadline</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 text-sm">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5 max-w-xs">
                      <p className="font-semibold text-slate-900">{r.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {r.reliefCenterName} · {r.emergencyType}
                      </p>
                      {r.instructions && (
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">{r.instructions}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {r.category}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusText
                        label={r.priority.toUpperCase()}
                        tone={
                          r.priority === 'critical'
                            ? 'danger'
                            : r.priority === 'high'
                              ? 'warning'
                              : 'info'
                        }
                      />
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-slate-900">{r.allocatedQuantity}</span>
                      <span className="text-slate-400"> / {r.requiredQuantity} </span>
                      <span className="text-slate-500">{r.unit}</span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateTime(r.deadline)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusText
                        label={r.status.replace('_', ' ')}
                        tone={
                          r.status === 'fulfilled'
                            ? 'success'
                            : r.status === 'delayed' || r.status === 'cancelled'
                              ? 'danger'
                              : r.status === 'in_transit' || r.status === 'allocated'
                                ? 'info'
                                : 'warning'
                        }
                      />
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {r.status !== 'cancelled' && r.allocatedQuantity < r.requiredQuantity && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              runAction(
                                `orch-${r.id}`,
                                () =>
                                  apiRequest('/api/orchestrator/run', {
                                    method: 'POST',
                                    body: { requestId: r.id, reason: `Dispatch for ${r.title}` },
                                  }),
                                `Orchestrated dispatch for "${r.title}".`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg"
                          >
                            <Play className="w-3 h-3" />
                            Dispatch
                          </button>
                        )}
                        {r.status !== 'cancelled' && r.status !== 'fulfilled' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(r)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() =>
                                runAction(
                                  `cancel-${r.id}`,
                                  () => apiRequest(`/api/requests/${r.id}/cancel`, { method: 'POST' }),
                                  `Request "${r.title}" cancelled and reservations released.`
                                )
                              }
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-rose-600 hover:text-rose-800"
                              title="Cancel Request"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassPanel>
    </motion.div>
  );
}
