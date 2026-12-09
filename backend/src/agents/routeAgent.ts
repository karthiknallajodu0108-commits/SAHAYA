import crypto from 'node:crypto';
import type { ResqGridStore } from '../database/store.ts';
import type { AgentRunRecord, CandidateRoute, SupplyRequest } from '../types/domain.ts';
import type { SupplierCandidate } from './supplyAgent.ts';
import { calculateOsrmCandidateRoutes } from '../services/geoService.ts';

export interface SupplierRoutePlan {
  supplierId: string;
  supplierName: string;
  bestRoute: CandidateRoute;
  alternatives: CandidateRoute[];
}

export interface RouteAgentResult {
  plans: SupplierRoutePlan[];
  osrmWarnings: string[];
  runRecord: AgentRunRecord;
}

export async function runRouteIntelligenceAgent(
  store: ResqGridStore,
  orchestrationId: string,
  request: SupplyRequest,
  supplierCandidates: SupplierCandidate[]
): Promise<RouteAgentResult> {
  const startedAt = new Date();
  const topSuppliers = supplierCandidates.slice(0, 3);
  const plans: SupplierRoutePlan[] = [];
  const osrmWarnings: string[] = [];
  const decisions: string[] = [];

  for (const cand of topSuppliers) {
    const { routes, osrmError } = await calculateOsrmCandidateRoutes(
      cand.supplier.lat,
      cand.supplier.lng,
      request.lat,
      request.lng,
      store.roadHazards
    );

    if (osrmError) {
      osrmWarnings.push(`${cand.supplier.code} -> ${request.reliefCenterName}: ${osrmError}`);
    }

    const best = routes[0];
    plans.push({
      supplierId: cand.supplier.id,
      supplierName: cand.supplier.name,
      bestRoute: best,
      alternatives: routes.slice(1),
    });

    decisions.push(
      `${cand.supplier.code} -> ${request.reliefCenterName}: ${best.distanceKm} km, ~${best.durationMinutes} min, ${best.hazardWarnings.length} hazard flag(s) [${best.source === 'osrm_live' ? 'OSRM Live' : 'OSRM Fallback Simulated'}].`
    );
  }

  const completedAt = new Date();
  const runRecord: AgentRunRecord = {
    id: crypto.randomUUID(),
    orchestrationId,
    agentName: 'Route Intelligence Agent',
    status: plans.length > 0 ? 'Completed' : 'Failed',
    currentTask: `Calculating candidate routes to ${request.reliefCenterName} across ${topSuppliers.length} supplier(s)`,
    startedAt: startedAt.toISOString(),
    completedAt: completedAt.toISOString(),
    durationMs: Math.max(1, completedAt.getTime() - startedAt.getTime()),
    inputSummary: {
      destination: request.reliefCenterName,
      supplierCandidatesEvaluated: topSuppliers.length,
      activeHazardsChecked: store.roadHazards.filter((h) => h.active).length,
    },
    outputSummary: {
      routePlansGenerated: plans.length,
      fastestMinutes: plans.length > 0 ? Math.min(...plans.map((p) => p.bestRoute.durationMinutes)) : null,
      disclaimer:
        'Candidate routes use OpenStreetMap topology and logged hazards only; they are not verified safe.',
    },
    decisions,
    errors: osrmWarnings,
    usedGemini: false,
    aiFallbackReason: null,
    dataSource: plans.every((p) => p.bestRoute.source === 'osrm_live') ? 'live_api' : 'simulated',
  };

  store.recordAgentRun(runRecord);
  return { plans, osrmWarnings, runRecord };
}
