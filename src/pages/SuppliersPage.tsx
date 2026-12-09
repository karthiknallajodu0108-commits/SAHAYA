import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Plus, Search } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  EmptyState,
  GlassPanel,
  LoadingSkeleton,
  PageHeader,
  ProvenanceLabel,
  StatusText,
} from '../components/DataPrimitives';
import { apiRequest } from '../services/api';

export function SuppliersPage() {
  const { workspace, workspaceLoading, busyAction, runAction } = useWorkspace();
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState('16.5062');
  const [lng, setLng] = useState('80.6480');
  const [maxDailyDispatchUnits, setMaxDailyDispatchUnits] = useState('1500');
  const [leadTimeMinutes, setLeadTimeMinutes] = useState('20');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('+91-866-255-0299');

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={5} />;
  if (!workspace) return null;

  const filtered = workspace.suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.code.toLowerCase().includes(search.toLowerCase()) ||
      s.address.toLowerCase().includes(search.toLowerCase())
  );

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      'add-supplier',
      () =>
        apiRequest('/api/suppliers', {
          method: 'POST',
          body: {
            name,
            code: code.toUpperCase(),
            address,
            lat: Number(lat),
            lng: Number(lng),
            availabilityStatus: 'available',
            maxDailyDispatchUnits: Number(maxDailyDispatchUnits),
            leadTimeMinutes: Number(leadTimeMinutes),
            contactName,
            contactPhone,
          },
        }),
      `Registered supplier "${name}".`
    );
    if (res) {
      setName('');
      setCode('');
      setAddress('');
      setContactName('');
      setShowAdd(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Supplier Directory"
        description="Manage emergency relief suppliers, daily dispatch capacities, lead times, and real-time operational availability."
        provenance={<ProvenanceLabel source="database" />}
        actions={
          <button
            type="button"
            onClick={() => setShowAdd((p) => !p)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showAdd ? 'Close Form' : 'Register Supplier'}
          </button>
        }
      />

      {showAdd && (
        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Register New Relief Supplier</h2>
          <form onSubmit={handleAddSupplier} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              placeholder="Supplier name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              placeholder="Code (e.g. SUP-WEST)"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              placeholder="Street address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              type="number"
              step="any"
              placeholder="Latitude"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              type="number"
              step="any"
              placeholder="Longitude"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              type="number"
              min={1}
              placeholder="Max daily dispatch units"
              value={maxDailyDispatchUnits}
              onChange={(e) => setMaxDailyDispatchUnits(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              type="number"
              min={5}
              placeholder="Lead time (minutes)"
              value={leadTimeMinutes}
              onChange={(e) => setLeadTimeMinutes(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              placeholder="Primary contact name"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              placeholder="Contact phone"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <div className="md:col-span-3 flex justify-end gap-2">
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
                Save Supplier
              </button>
            </div>
          </form>
        </GlassPanel>
      )}

      <GlassPanel className="p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search suppliers by name, code, or address..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
          />
        </div>
      </GlassPanel>

      <GlassPanel className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState title="No suppliers found" description="Try clearing your search or register a new supplier." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                  <th className="py-3.5 px-5">Supplier</th>
                  <th className="py-3.5 px-4">Location &amp; Coordinates</th>
                  <th className="py-3.5 px-4 text-right">Available / Reserved</th>
                  <th className="py-3.5 px-4 text-right">Daily Capacity</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Availability Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {filtered.map((s) => {
                  const items = workspace.inventory.filter((i) => i.supplierId === s.id);
                  const avail = items.reduce((sum, i) => sum + i.availableQuantity, 0);
                  const resv = items.reduce((sum, i) => sum + i.reservedQuantity, 0);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-slate-900">{s.name}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {s.code} · {s.contactName} ({s.contactPhone})
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <p>{s.address}</p>
                        <p className="font-mono text-slate-400 tabular-nums">
                          {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                        <span className="font-semibold text-slate-900">{avail.toLocaleString()}</span>
                        <span className="text-slate-400"> / {resv.toLocaleString()} resv</span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                        {s.maxDailyDispatchUnits.toLocaleString()} u/day
                      </td>
                      <td className="py-3.5 px-4">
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
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <select
                          aria-label={`Set status for ${s.name}`}
                          value={s.availabilityStatus}
                          disabled={busyAction !== null}
                          onChange={(e) =>
                            runAction(
                              `sup-status-${s.id}`,
                              () =>
                                apiRequest(`/api/suppliers/${s.id}/status`, {
                                  method: 'PATCH',
                                  body: { availabilityStatus: e.target.value },
                                }),
                              `Updated ${s.name} status to ${e.target.value}.`
                            )
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-700"
                        >
                          <option value="available">Available</option>
                          <option value="limited">Limited</option>
                          <option value="unavailable">Unavailable</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </GlassPanel>
    </motion.div>
  );
}
