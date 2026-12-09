import crypto from 'node:crypto';
import type { ResqGridStore } from '../database/store.ts';
import type {
  AgentRunRecord,
  Supplier,
  SupplierInventoryItem,
  SupplyRequest,
} from '../types/domain.ts';
import { haversineKm } from '../services/geoService.ts';

export interface SupplierCandidate {
  supplier: Supplier;
  inventory: SupplierInventoryItem;
  distanceKm: number;
  canFullySatisfy: boolean;
  maxAllocatableUnits: number;
}

export interface SupplyAgentResult {
  candidates: SupplierCandidate[];
  totalAvailableStock: number;
  shortageUnits: number;
  runRecord: AgentRunRecord;
}

export function runSupplyIntelligenceAgent(
  store: ResqGridStore,
  orchestrationId: string,
  request: SupplyRequest
): SupplyAgentResult {
  const startedAt = new Date();
  const remainingNeed = Math.max(0, request.requiredQuantity - request.allocatedQuantity);

  const candidates: SupplierCandidate[] = [];
  const decisions: string[] = [];

  for (const supplier of store.suppliers) {
    if (supplier.availabilityStatus === 'unavailable') {
      decisions.push(`Excluded ${supplier.name}: supplier status is unavailable.`);
      continue;
    }

    const inv = store.inventory.find(
      (i) => i.supplierId === supplier.id && i.category === request.category
    );

    if (!inv || inv.availableQuantity <= 0) {
      continue;
    }

    const dist = Number(haversineKm(supplier.lat, supplier.lng, request.lat, request.lng).toFixed(2));
    const maxAllocatable = Math.min(inv.availableQuantity, remainingNeed);
    candidates.push({
      supplier,
      inventory: inv,
      distanceKm: dist,
      canFullySatisfy: inv.availableQuantity >= remainingNeed,
      maxAllocatableUnits: maxAllocatable,
    });
  }

  candidates.sort((a, b) => {
    if (a.canFullySatisfy !== b.canFullySatisfy) return a.canFullySatisfy ? -1 : 1;
    if (a.supplier.availabilityStatus !== b.supplier.availabilityStatus) {
      return a.supplier.availabilityStatus === 'available' ? -1 : 1;
    }
    return a.distanceKm - b.distanceKm;
  });

  const totalAvailableStock = candidates.reduce((acc, c) => acc + c.inventory.availableQuantity, 0);
  const shortageUnits = Math.max(0, remainingNeed - totalAvailableStock);

  for (const c of candidates) {
    decisions.push(
      `Eligible ${c.supplier.name} (${c.supplier.code}): ${c.inventory.availableQuantity} ${c.inventory.unit} available, ${c.distanceKm} km straight-line.`
    );
  }

  if (shortageUnits > 0) {
    decisions.push(
      `Shortage flagged for ${request.category}: ${shortageUnits} ${request.unit} short across active suppliers.`
    );
  }

  const completedAt = new Date();
  const runRecord: AgentRunRecord = {
    id: crypto.randomUUID(),
    orchestrationId,
    agentName: 'Supply Intelligence Agent',
    status: candidates.length > 0 ? 'Completed' : 'Failed',
    currentTask: `Inspecting ${request.category} stock for "${request.title}"`,
    startedAt: startedAt.toISOString(),
    completedAt: completedAt.toISOString(),
    durationMs: Math.max(1, completedAt.getTime() - startedAt.getTime()),
    inputSummary: {
      requestId: request.id,
      category: request.category,
      remainingNeed,
    },
    outputSummary: {
      eligibleSuppliers: candidates.length,
      totalAvailableStock,
      shortageUnits,
    },
    decisions,
    errors:
      candidates.length === 0
        ? [`No available supplier currently holds stock for ${request.category}.`]
        : [],
    usedGemini: false,
    aiFallbackReason: null,
    dataSource: 'database',
  };

  store.recordAgentRun(runRecord);
  return { candidates, totalAvailableStock, shortageUnits, runRecord };
}
