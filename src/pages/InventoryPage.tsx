import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Minus, Plus } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  EmptyState,
  GlassPanel,
  LoadingSkeleton,
  PageHeader,
  ProvenanceLabel,
  StatusText,
  formatShortTime,
} from '../components/DataPrimitives';
import { apiRequest } from '../services/api';
import { RESOURCE_CATEGORIES, type ResourceCategory } from '../types/resqgrid';

export function InventoryPage() {
  const { workspace, workspaceLoading, busyAction, runAction } = useWorkspace();
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showAdd, setShowAdd] = useState(false);

  const [supplierId, setSupplierId] = useState('');
  const [category, setCategory] = useState<ResourceCategory>('Drinking water');
  const [unit, setUnit] = useState('cases (24L)');
  const [totalQuantity, setTotalQuantity] = useState('300');
  const [reorderThreshold, setReorderThreshold] = useState('80');
  const [unitWeightKg, setUnitWeightKg] = useState('10');

  const inventory = workspace?.inventory ?? [];
  const filtered = useMemo(() => {
    if (categoryFilter === 'all') return inventory;
    return inventory.filter((i) => i.category === categoryFilter);
  }, [inventory, categoryFilter]);

  if (workspaceLoading && !workspace) return <LoadingSkeleton rows={6} />;
  if (!workspace) return null;

  const handleAdjust = (id: string, delta: number, label: string) =>
    runAction(
      `adj-${id}`,
      () =>
        apiRequest(`/api/inventory/${id}/adjust`, {
          method: 'PATCH',
          body: { delta, reason: label },
        }),
      `Inventory updated (${delta > 0 ? `+${delta}` : delta} units).`
    );

  const handleAddLine = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSupplier = supplierId || workspace.suppliers[0]?.id;
    if (!targetSupplier) return;
    const res = await runAction(
      'add-inv',
      () =>
        apiRequest('/api/inventory', {
          method: 'POST',
          body: {
            supplierId: targetSupplier,
            category,
            unit,
            totalQuantity: Number(totalQuantity),
            reorderThreshold: Number(reorderThreshold),
            unitWeightKg: Number(unitWeightKg),
          },
        }),
      'Inventory line created.'
    );
    if (res) setShowAdd(false);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <PageHeader
        title="Resource Inventory"
        description="Atomic stock ledger enforcing non-negative quantities, over-reservation guards, and duplicate reservation prevention."
        provenance={<ProvenanceLabel source="database" />}
        actions={
          <button
            type="button"
            onClick={() => setShowAdd((p) => !p)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {showAdd ? 'Close Form' : 'Add Stock Line'}
          </button>
        }
      />

      {showAdd && (
        <GlassPanel className="p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Add Supplier Stock Line</h2>
          <form onSubmit={handleAddLine} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <select
              value={supplierId || workspace.suppliers[0]?.id || ''}
              onChange={(e) => setSupplierId(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            >
              {workspace.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ResourceCategory)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            >
              {RESOURCE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Unit (e.g. cases, kits)"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              type="number"
              min={0}
              placeholder="Total Quantity"
              value={totalQuantity}
              onChange={(e) => setTotalQuantity(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              type="number"
              min={0}
              placeholder="Reorder Threshold"
              value={reorderThreshold}
              onChange={(e) => setReorderThreshold(e.target.value)}
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 bg-white"
            />
            <input
              required
              type="number"
              step="0.1"
              min={0.1}
              placeholder="Unit weight (kg)"
              value={unitWeightKg}
              onChange={(e) => setUnitWeightKg(e.target.value)}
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
                Add Stock
              </button>
            </div>
          </form>
        </GlassPanel>
      )}

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white/80 border border-slate-200/80 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
            categoryFilter === 'all' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All Categories
        </button>
        {RESOURCE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              categoryFilter === cat ? 'bg-sky-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Inventory Table */}
      <GlassPanel className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState title="No inventory items in this category" description="Add a stock line or pick another category." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                  <th className="py-3.5 px-5">Supplier &amp; Category</th>
                  <th className="py-3.5 px-4 text-right">Total</th>
                  <th className="py-3.5 px-4 text-right">Reserved</th>
                  <th className="py-3.5 px-4 text-right">Available</th>
                  <th className="py-3.5 px-4">Health</th>
                  <th className="py-3.5 px-5 text-right">Validated Adjustment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {filtered.map((item) => {
                  const low = item.availableQuantity <= item.reorderThreshold;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-slate-900">{item.category}</p>
                        <p className="text-xs text-slate-500">
                          {item.supplierName} · {item.unit} ({item.unitWeightKg} kg/u)
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                        {item.totalQuantity.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-sky-700">
                        {item.reservedQuantity.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {item.availableQuantity.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusText
                          label={
                            item.availableQuantity === 0
                              ? 'Depleted'
                              : low
                                ? `Low (<= ${item.reorderThreshold})`
                                : 'Healthy'
                          }
                          tone={
                            item.availableQuantity === 0
                              ? 'danger'
                              : low
                                ? 'warning'
                                : 'success'
                          }
                        />
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleAdjust(item.id, -50, 'Operator manual shrinkage adjustment')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                          >
                            <Minus className="w-3 h-3" /> 50
                          </button>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleAdjust(item.id, 100, 'Emergency restock replenishment')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg"
                          >
                            <Plus className="w-3 h-3" /> 100
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </GlassPanel>

      {/* Atomic Inventory Transaction Ledger */}
      <GlassPanel className="p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-3">
          Atomic Reservation &amp; Restock Ledger
        </h2>
        {workspace.inventoryTransactions.length === 0 ? (
          <p className="text-xs text-slate-500">
            No stock transactions recorded yet. Reservations created by the Delivery Operations Agent appear here.
          </p>
        ) : (
          <div className="divide-y divide-slate-200/70 max-h-[300px] overflow-y-auto">
            {workspace.inventoryTransactions.slice(0, 20).map((tx) => (
              <div key={tx.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold uppercase text-slate-900">{tx.type}</span>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span className="text-slate-700">{tx.reason}</span>
                  <p className="text-[11px] text-slate-500 mt-0.5">Actor: {tx.actor}</p>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <p className="font-semibold text-slate-900">
                    {tx.previousAvailable} &rarr; {tx.newAvailable} ({tx.quantity}u)
                  </p>
                  <p className="text-[11px] text-slate-400">{formatShortTime(tx.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassPanel>
    </motion.div>
  );
}
