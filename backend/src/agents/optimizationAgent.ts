import crypto from 'node:crypto';
import type { ResqGridStore } from '../database/store.ts';
import type {
  AgentRunRecord,
  CandidateRoute,
  OptimizationResult,
  SupplyRequest,
  WeatherObservation,
} from '../types/domain.ts';
import type { SupplierCandidate } from './supplyAgent.ts';
import type { VehicleCandidate } from './fleetAgent.ts';
import type { SupplierRoutePlan } from './routeAgent.ts';
import { requestGeminiAllocationAdvice } from '../services/geminiService.ts';

export interface ValidatedAllocationPlan {
  supplierCandidate: SupplierCandidate;
  vehicleCandidate: VehicleCandidate;
  route: CandidateRoute;
  allocatedQuantity: number;
  shortageQuantity: number;
  requiredWeightKg: number;
  optimizationRecord: OptimizationResult;
  runRecord: AgentRunRecord;
}

export async function runOptimizationAgent(
  store: ResqGridStore,
  orchestrationId: string,
  request: SupplyRequest,
  supplierCandidates: SupplierCandidate[],
  fleetCandidates: VehicleCandidate[],
  routePlans: SupplierRoutePlan[],
  weatherObservation?: WeatherObservation
): Promise<{ plan: ValidatedAllocationPlan | null; runRecord: AgentRunRecord }> {
  const startedAt = new Date();
  const remainingNeed = Math.max(0, request.requiredQuantity - request.allocatedQuantity);
  const decisions: string[] = [];
  const errors: string[] = [];

  if (remainingNeed <= 0) {
    const completedAt = new Date();
    const runRecord: AgentRunRecord = {
      id: crypto.randomUUID(),
      orchestrationId,
      agentName: 'Optimization Agent',
      status: 'Completed',
      currentTask: `Request "${request.title}" is already fulfilled`,
      startedAt: startedAt.toISOString(),
      completedAt: completedAt.toISOString(),
      durationMs: Math.max(1, completedAt.getTime() - startedAt.getTime()),
      inputSummary: { requestId: request.id, remainingNeed: 0 },
      outputSummary: { allocatedQuantity: 0 },
      decisions: ['Request already satisfied; no additional allocation needed.'],
      errors: [],
      usedGemini: false,
      aiFallbackReason: null,
      dataSource: 'database',
    };
    store.recordAgentRun(runRecord);
    return { plan: null, runRecord };
  }

  // Build valid deterministic combinations
  interface Combo {
    supplierCandidate: SupplierCandidate;
    vehicleCandidate: VehicleCandidate;
    route: CandidateRoute;
    allocatableQty: number;
    weightKg: number;
    score: number;
  }

  const combos: Combo[] = [];

  for (const sup of supplierCandidates) {
    const routePlan = routePlans.find((rp) => rp.supplierId === sup.supplier.id);
    if (!routePlan) continue;

    for (const veh of fleetCandidates) {
      const maxByWeight = Math.floor(veh.vehicle.maxPayloadKg / sup.inventory.unitWeightKg);
      const allocatableQty = Math.min(
        remainingNeed,
        sup.inventory.availableQuantity,
        veh.vehicle.capacityUnits,
        Math.max(1, maxByWeight)
      );
      if (allocatableQty <= 0) continue;

      const fulfillmentRatio = allocatableQty / remainingNeed;
      const hazardPenalty = routePlan.bestRoute.hazardWarnings.length * 25;
      const durationPenalty = routePlan.bestRoute.durationMinutes * 0.7;
      const distancePenalty = routePlan.bestRoute.distanceKm * 0.5;
      const weatherPenalty = weatherObservation?.riskLevel === 'high' ? 8 : 0;

      const score =
        fulfillmentRatio * 100 +
        veh.suitabilityScore * 0.65 -
        hazardPenalty -
        durationPenalty -
        distancePenalty -
        weatherPenalty;

      combos.push({
        supplierCandidate: sup,
        vehicleCandidate: veh,
        route: routePlan.bestRoute,
        allocatableQty,
        weightKg: Number((allocatableQty * sup.inventory.unitWeightKg).toFixed(1)),
        score: Number(score.toFixed(2)),
      });
    }
  }

  combos.sort((a, b) => b.score - a.score);

  if (combos.length === 0) {
    errors.push('No valid supplier + vehicle + route combination satisfies constraints.');
    const completedAt = new Date();
    const runRecord: AgentRunRecord = {
      id: crypto.randomUUID(),
      orchestrationId,
      agentName: 'Optimization Agent',
      status: 'Failed',
      currentTask: `Optimizing allocation for "${request.title}"`,
      startedAt: startedAt.toISOString(),
      completedAt: completedAt.toISOString(),
      durationMs: Math.max(1, completedAt.getTime() - startedAt.getTime()),
      inputSummary: {
        requestId: request.id,
        supplierOptions: supplierCandidates.length,
        vehicleOptions: fleetCandidates.length,
      },
      outputSummary: { feasibleCombinations: 0 },
      decisions: ['Unable to allocate due to stock or fleet exhaustion.'],
      errors,
      usedGemini: false,
      aiFallbackReason: null,
      dataSource: 'database',
    };
    store.recordAgentRun(runRecord);
    return { plan: null, runRecord };
  }

  // Ask Gemini for structured optimization advice among top 6 feasible combinations
  const topCombos = combos.slice(0, 6);
  const geminiAdvice = await requestGeminiAllocationAdvice({
    request: {
      id: request.id,
      title: request.title,
      priority: request.priority,
      category: request.category,
      requiredQuantity: remainingNeed,
      reliefCenterName: request.reliefCenterName,
    },
    weatherRisk: {
      riskLevel: weatherObservation?.riskLevel ?? 'moderate',
      precipitationMm: weatherObservation?.precipitationMm ?? 0,
      windSpeedKmh: weatherObservation?.windSpeedKmh ?? 0,
      notes: weatherObservation?.riskNotes ?? 'No weather observation available.',
    },
    candidates: topCombos.map((c) => ({
      supplierId: c.supplierCandidate.supplier.id,
      supplierName: c.supplierCandidate.supplier.name,
      availableQuantity: c.supplierCandidate.inventory.availableQuantity,
      vehicleId: c.vehicleCandidate.vehicle.id,
      vehicleCode: c.vehicleCandidate.vehicle.vehicleCode,
      vehicleType: c.vehicleCandidate.vehicle.vehicleType,
      vehicleCapacityUnits: c.vehicleCandidate.vehicle.capacityUnits,
      distanceKm: c.route.distanceKm,
      durationMinutes: c.route.durationMinutes,
      hazardCount: c.route.hazardWarnings.length,
    })),
  });

  // Deterministic Backend Validation: Never trust AI output directly as authorization!
  let selected = combos[0];
  let aiRecommendationUsed = false;
  const validationNotes: string[] = [];

  if (geminiAdvice.usedGemini && geminiAdvice.data) {
    const aiMatch = combos.find(
      (c) =>
        c.supplierCandidate.supplier.id === geminiAdvice.data!.recommendedSupplierId &&
        c.vehicleCandidate.vehicle.id === geminiAdvice.data!.recommendedVehicleId
    );
    if (aiMatch) {
      // Re-verify live store state deterministically
      const liveInv = store.inventory.find((i) => i.id === aiMatch.supplierCandidate.inventory.id);
      const liveVeh = store.vehicles.find((v) => v.id === aiMatch.vehicleCandidate.vehicle.id);
      if (
        liveInv &&
        liveInv.availableQuantity >= aiMatch.allocatableQty &&
        liveVeh &&
        liveVeh.availability === 'available' &&
        liveVeh.capacityUnits >= aiMatch.allocatableQty
      ) {
        selected = aiMatch;
        aiRecommendationUsed = true;
        validationNotes.push(
          `AI recommendation (${aiMatch.supplierCandidate.supplier.code} + ${aiMatch.vehicleCandidate.vehicle.vehicleCode}) passed deterministic inventory & fleet validation.`
        );
      } else {
        validationNotes.push(
          'AI recommendation rejected by deterministic stock/fleet validator; reverted to highest-ranked validated plan.'
        );
      }
    } else {
      validationNotes.push(
        'AI recommended an ineligible supplier/vehicle pair; deterministic validator enforced top feasible combination.'
      );
    }
  } else {
    validationNotes.push(
      geminiAdvice.fallbackReason ||
        'Deterministic multi-factor optimization selected optimal supplier, vehicle, and route.'
    );
  }

  const shortageQuantity = Math.max(0, remainingNeed - selected.allocatableQty);
  const aiRationale =
    aiRecommendationUsed && geminiAdvice.data
      ? `${geminiAdvice.data.rationale} ${geminiAdvice.data.riskAdvisory}`.trim()
      : `Deterministic score ${selected.score}: paired ${selected.supplierCandidate.supplier.name} (${selected.allocatableQty} ${request.unit}) with ${selected.vehicleCandidate.vehicle.vehicleCode} (${selected.vehicleCandidate.suitabilityNote}) over ${selected.route.distanceKm} km (~${selected.route.durationMinutes} min).`;

  decisions.push(
    `Selected ${selected.supplierCandidate.supplier.name} -> ${selected.allocatableQty} ${request.unit} via ${selected.vehicleCandidate.vehicle.vehicleCode}.`
  );
  if (shortageQuantity > 0) {
    decisions.push(
      `Remaining unallocated shortage: ${shortageQuantity} ${request.unit} (requires secondary wave or restock).`
    );
  }
  decisions.push(...validationNotes);

  const optimizationRecord: OptimizationResult = {
    id: crypto.randomUUID(),
    orchestrationId,
    requestId: request.id,
    createdAt: new Date().toISOString(),
    selectedSupplierId: selected.supplierCandidate.supplier.id,
    selectedVehicleId: selected.vehicleCandidate.vehicle.id,
    allocatedQuantity: selected.allocatableQty,
    shortageQuantity,
    estimatedDistanceKm: selected.route.distanceKm,
    estimatedDurationMin: selected.route.durationMinutes,
    aiRecommendationUsed,
    aiRationale,
    deterministicValidationPassed: true,
    validationNotes,
    dataSource: aiRecommendationUsed ? 'ai_recommendation' : 'database',
  };
  store.optimizationResults.unshift(optimizationRecord);

  const completedAt = new Date();
  const runRecord: AgentRunRecord = {
    id: crypto.randomUUID(),
    orchestrationId,
    agentName: 'Optimization Agent',
    status: 'Completed',
    currentTask: `Validated allocation plan for "${request.title}"`,
    startedAt: startedAt.toISOString(),
    completedAt: completedAt.toISOString(),
    durationMs: Math.max(1, completedAt.getTime() - startedAt.getTime()),
    inputSummary: {
      requestId: request.id,
      feasibleCombos: combos.length,
      remainingNeed,
    },
    outputSummary: {
      selectedSupplier: selected.supplierCandidate.supplier.name,
      selectedVehicle: selected.vehicleCandidate.vehicle.vehicleCode,
      allocatedQuantity: selected.allocatableQty,
      shortageQuantity,
      deterministicValidationPassed: true,
    },
    decisions,
    errors,
    usedGemini: aiRecommendationUsed,
    aiFallbackReason: geminiAdvice.fallbackReason,
    dataSource: aiRecommendationUsed ? 'ai_recommendation' : 'database',
  };

  store.recordAgentRun(runRecord);

  return {
    plan: {
      supplierCandidate: selected.supplierCandidate,
      vehicleCandidate: selected.vehicleCandidate,
      route: selected.route,
      allocatedQuantity: selected.allocatableQty,
      shortageQuantity,
      requiredWeightKg: selected.weightKg,
      optimizationRecord,
      runRecord,
    },
    runRecord,
  };
}
