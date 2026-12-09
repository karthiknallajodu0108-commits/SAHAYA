import crypto from 'node:crypto';
import type { ResqGridStore } from '../database/store.ts';
import type { AgentRunRecord, ResourceCategory, SupplyRequest, Vehicle } from '../types/domain.ts';
import { haversineKm } from '../services/geoService.ts';

export interface VehicleCandidate {
  vehicle: Vehicle;
  suitabilityScore: number;
  suitabilityNote: string;
  distanceToOriginKm: number;
}

export interface FleetAgentResult {
  availableVehicles: VehicleCandidate[];
  runRecord: AgentRunRecord;
}

function scoreVehicleForCategory(vehicle: Vehicle, category: ResourceCategory, requiredUnits: number): {
  score: number;
  note: string;
} {
  let score = 50;
  let note = 'General relief transport';

  if (category === 'Medical supplies' && vehicle.vehicleType === 'Refrigerated Medical Van') {
    score += 45;
    note = 'Cold-chain medical match';
  } else if (category === 'Rescue equipment' && vehicle.vehicleType === 'Amphibious Rescue Truck') {
    score += 45;
    note = 'Flood-capable swift-water carrier';
  } else if (
    (category === 'Drinking water' || category === 'Food') &&
    (vehicle.vehicleType === 'Heavy Cargo Carrier' || vehicle.vehicleType === 'High-Clearance 4x4 Truck')
  ) {
    score += 35;
    note = 'High-volume flood-clearance payload match';
  } else if (vehicle.vehicleType === 'High-Clearance 4x4 Truck') {
    score += 20;
    note = 'High-clearance all-weather capability';
  }

  if (vehicle.capacityUnits >= requiredUnits) {
    score += 25;
    // Slight preference for right-sized vehicles so heavy carriers stay free for bulk loads
    const utilization = requiredUnits / vehicle.capacityUnits;
    score += Math.round(utilization * 15);
  } else {
    // Partial fulfillment capability
    score -= 10;
    note += ` (partial capacity: ${vehicle.capacityUnits}/${requiredUnits})`;
  }

  return { score, note };
}

export function runFleetManagementAgent(
  store: ResqGridStore,
  orchestrationId: string,
  request: SupplyRequest,
  referenceLat: number,
  referenceLng: number
): FleetAgentResult {
  const startedAt = new Date();
  const remainingNeed = Math.max(0, request.requiredQuantity - request.allocatedQuantity);

  const candidates: VehicleCandidate[] = [];
  const decisions: string[] = [];

  for (const vehicle of store.vehicles) {
    if (vehicle.availability !== 'available' || vehicle.assignedOrderId) {
      decisions.push(
        `Skipped ${vehicle.vehicleCode} (${vehicle.vehicleType}): ${vehicle.availability}.`
      );
      continue;
    }

    const dist = Number(
      haversineKm(vehicle.currentLat, vehicle.currentLng, referenceLat, referenceLng).toFixed(2)
    );
    const { score, note } = scoreVehicleForCategory(vehicle, request.category, remainingNeed);
    const distanceAdjustedScore = Math.max(1, score - Math.round(dist * 0.6));

    candidates.push({
      vehicle,
      suitabilityScore: distanceAdjustedScore,
      suitabilityNote: note,
      distanceToOriginKm: dist,
    });
  }

  candidates.sort((a, b) => b.suitabilityScore - a.suitabilityScore);

  for (const c of candidates) {
    decisions.push(
      `Ready ${c.vehicle.vehicleCode} (${c.vehicle.vehicleType}): cap ${c.vehicle.capacityUnits} units, ${c.distanceToOriginKm} km from hub — ${c.suitabilityNote}.`
    );
  }

  const completedAt = new Date();
  const runRecord: AgentRunRecord = {
    id: crypto.randomUUID(),
    orchestrationId,
    agentName: 'Fleet Management Agent',
    status: candidates.length > 0 ? 'Completed' : 'Failed',
    currentTask: `Evaluating fleet readiness for ${request.category} (${remainingNeed} ${request.unit})`,
    startedAt: startedAt.toISOString(),
    completedAt: completedAt.toISOString(),
    durationMs: Math.max(1, completedAt.getTime() - startedAt.getTime()),
    inputSummary: {
      requestId: request.id,
      category: request.category,
      requiredUnits: remainingNeed,
    },
    outputSummary: {
      availableVehicleCount: candidates.length,
      topVehicle: candidates[0]?.vehicle.vehicleCode ?? null,
    },
    decisions,
    errors:
      candidates.length === 0
        ? ['No vehicles are currently available for dispatch; mission requires reoptimization or fleet release.']
        : [],
    usedGemini: false,
    aiFallbackReason: null,
    dataSource: 'simulated',
  };

  store.recordAgentRun(runRecord);
  return { availableVehicles: candidates, runRecord };
}
