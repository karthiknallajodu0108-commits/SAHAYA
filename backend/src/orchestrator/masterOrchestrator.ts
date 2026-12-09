import crypto from 'node:crypto';
import type { ResqGridStore } from '../database/store.ts';
import type { AgentRunRecord, DeliveryOrder, PriorityLevel, SupplyRequest } from '../types/domain.ts';
import { runWeatherIntelligenceAgent } from '../agents/weatherAgent.ts';
import { runSupplyIntelligenceAgent } from '../agents/supplyAgent.ts';
import { runFleetManagementAgent } from '../agents/fleetAgent.ts';
import { runRouteIntelligenceAgent } from '../agents/routeAgent.ts';
import { runOptimizationAgent } from '../agents/optimizationAgent.ts';
import { runDeliveryOperationsAgent, updateDeliveryOrderStatus } from '../agents/deliveryAgent.ts';

const PRIORITY_WEIGHT: Record<PriorityLevel, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export interface OrchestrationSummary {
  orchestrationId: string;
  processedRequestCount: number;
  createdOrders: DeliveryOrder[];
  unfulfilledRequestIds: string[];
  weatherHighestRisk: 'high' | 'moderate' | 'low';
  durationMs: number;
  masterRunRecord: AgentRunRecord;
}

/**
 * Master Orchestrator executing the full 13-step multi-agent workflow:
 * 1. Receive emergency request(s)
 * 2. Analyze weather (Weather Intelligence Agent)
 * 3. Identify suppliers & 4. Check supplier stock (Supply Intelligence Agent)
 * 5. Check fleet availability (Fleet Management Agent)
 * 6. Calculate candidate routes (Route Intelligence Agent)
 * 7. Optimize allocations & 8. Validate deterministically (Optimization Agent)
 * 9. Reserve simulated stock, 10. Assign simulated vehicles, 11. Generate simulated delivery orders (Delivery Operations Agent)
 * 12. Track delivery progress & 13. Update dashboard analytics
 */
export async function runMasterOrchestrator(
  store: ResqGridStore,
  options: {
    requestId?: string;
    actorEmail: string;
    reason?: string;
  }
): Promise<OrchestrationSummary> {
  const orchestrationId = crypto.randomUUID();
  const startedAt = new Date();
  const decisions: string[] = [];
  const errors: string[] = [];
  const createdOrders: DeliveryOrder[] = [];
  const unfulfilledRequestIds: string[] = [];

  const targetRequests: SupplyRequest[] = options.requestId
    ? store.requests.filter((r) => r.id === options.requestId && r.status !== 'cancelled')
    : store.requests
        .filter(
          (r) =>
            r.status !== 'cancelled' &&
            r.status !== 'fulfilled' &&
            r.requiredQuantity > r.allocatedQuantity
        )
        .sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]);

  store.recordAgentMessage({
    orchestrationId,
    fromAgent: 'Master Orchestrator',
    toAgent: 'Weather Intelligence Agent',
    messageType: 'dispatch',
    summary: `Initiating ${options.reason || 'multi-agent mission orchestration'} for ${targetRequests.length} relief request(s).`,
    payload: {
      requestIds: targetRequests.map((r) => r.id),
      actor: options.actorEmail,
    },
  });

  // Step 2: Analyze Weather across impacted relief centers
  const weatherResult = await runWeatherIntelligenceAgent(store, orchestrationId);
  decisions.push(
    `Weather Intelligence Agent assessed ${weatherResult.observations.length} center(s); highest risk: ${weatherResult.highestRisk.toUpperCase()}.`
  );

  store.recordAgentMessage({
    orchestrationId,
    fromAgent: 'Weather Intelligence Agent',
    toAgent: 'Master Orchestrator',
    messageType: 'data_handoff',
    summary: weatherResult.operationalSummary,
    payload: {
      highestRisk: weatherResult.highestRisk,
      observationsCount: weatherResult.observations.length,
    },
  });

  // Coordinate each prioritized request sequentially so inventory & fleet locks stay strictly atomic
  for (const req of targetRequests) {
    req.status = 'planning';
    req.updatedAt = new Date().toISOString();

    // Steps 3 & 4: Supply Intelligence Agent
    store.recordAgentMessage({
      orchestrationId,
      fromAgent: 'Master Orchestrator',
      toAgent: 'Supply Intelligence Agent',
      messageType: 'dispatch',
      summary: `Search available suppliers and stock for ${req.requiredQuantity - req.allocatedQuantity} ${req.unit} of ${req.category}.`,
      payload: { requestId: req.id, category: req.category },
    });

    const supplyResult = runSupplyIntelligenceAgent(store, orchestrationId, req);

    if (supplyResult.candidates.length === 0) {
      req.status = 'delayed';
      unfulfilledRequestIds.push(req.id);
      errors.push(`No supplier stock available for "${req.title}" (${req.category}).`);
      store.addNotification(
        `Supply Shortage: ${req.category}`,
        `Could not allocate "${req.title}" because no available supplier has remaining stock.`,
        'critical',
        'inventory',
        'database'
      );
      continue;
    }

    store.recordAgentMessage({
      orchestrationId,
      fromAgent: 'Supply Intelligence Agent',
      toAgent: 'Fleet Management Agent',
      messageType: 'data_handoff',
      summary: `Found ${supplyResult.candidates.length} supplier(s) with ${supplyResult.totalAvailableStock} total ${req.unit} available.`,
      payload: {
        requestId: req.id,
        topSupplier: supplyResult.candidates[0].supplier.name,
      },
    });

    // Step 5: Fleet Management Agent
    const fleetResult = runFleetManagementAgent(
      store,
      orchestrationId,
      req,
      supplyResult.candidates[0].supplier.lat,
      supplyResult.candidates[0].supplier.lng
    );

    if (fleetResult.availableVehicles.length === 0) {
      req.status = 'delayed';
      unfulfilledRequestIds.push(req.id);
      errors.push(`No vehicles available for "${req.title}".`);
      store.recordAgentMessage({
        orchestrationId,
        fromAgent: 'Fleet Management Agent',
        toAgent: 'Master Orchestrator',
        messageType: 'warning',
        summary: `Zero available vehicles for "${req.title}". Queued for next fleet release.`,
        payload: { requestId: req.id },
      });
      continue;
    }

    // Step 6: Route Intelligence Agent
    store.recordAgentMessage({
      orchestrationId,
      fromAgent: 'Master Orchestrator',
      toAgent: 'Route Intelligence Agent',
      messageType: 'dispatch',
      summary: `Calculate OSRM candidate routes from top ${Math.min(3, supplyResult.candidates.length)} supplier(s) to ${req.reliefCenterName}.`,
      payload: { requestId: req.id },
    });

    const routeResult = await runRouteIntelligenceAgent(
      store,
      orchestrationId,
      req,
      supplyResult.candidates
    );

    const centerWeather = weatherResult.observations.find(
      (w) => w.reliefCenterId === req.reliefCenterId
    );

    // Steps 7 & 8: Optimization Agent (Gemini advice + mandatory deterministic backend validation)
    store.recordAgentMessage({
      orchestrationId,
      fromAgent: 'Route Intelligence Agent',
      toAgent: 'Optimization Agent',
      messageType: 'data_handoff',
      summary: `Delivered ${routeResult.plans.length} candidate route plan(s) for multi-constraint optimization.`,
      payload: { requestId: req.id },
    });

    const optResult = await runOptimizationAgent(
      store,
      orchestrationId,
      req,
      supplyResult.candidates,
      fleetResult.availableVehicles,
      routeResult.plans,
      centerWeather
    );

    if (!optResult.plan) {
      req.status = 'delayed';
      unfulfilledRequestIds.push(req.id);
      errors.push(`Optimization could not find a feasible validated plan for "${req.title}".`);
      continue;
    }

    store.recordAgentMessage({
      orchestrationId,
      fromAgent: 'Optimization Agent',
      toAgent: 'Delivery Operations Agent',
      messageType: 'validation',
      summary: `Validated allocation: ${optResult.plan.allocatedQuantity} ${req.unit} from ${optResult.plan.supplierCandidate.supplier.code} via ${optResult.plan.vehicleCandidate.vehicle.vehicleCode}.`,
      payload: {
        requestId: req.id,
        supplierId: optResult.plan.supplierCandidate.supplier.id,
        vehicleId: optResult.plan.vehicleCandidate.vehicle.id,
        quantity: optResult.plan.allocatedQuantity,
      },
    });

    // Steps 9, 10, 11: Delivery Operations Agent
    const deliveryResult = runDeliveryOperationsAgent(
      store,
      orchestrationId,
      req,
      optResult.plan,
      options.actorEmail
    );

    if (deliveryResult.order) {
      createdOrders.push(deliveryResult.order);
      decisions.push(
        `Dispatched ${deliveryResult.order.orderCode}: ${deliveryResult.order.quantity} ${req.unit} (${req.category}) -> ${req.reliefCenterName} via ${deliveryResult.order.vehicleCode}.`
      );
      store.recordAgentMessage({
        orchestrationId,
        fromAgent: 'Delivery Operations Agent',
        toAgent: 'Master Orchestrator',
        messageType: 'data_handoff',
        summary: `Order ${deliveryResult.order.orderCode} stock reserved, vehicle assigned, and simulated dispatch started.`,
        payload: {
          orderCode: deliveryResult.order.orderCode,
          status: deliveryResult.order.status,
        },
      });
    } else {
      req.status = 'delayed';
      unfulfilledRequestIds.push(req.id);
      errors.push(`Delivery dispatch failed for "${req.title}".`);
    }
  }

  const completedAt = new Date();
  const durationMs = Math.max(1, completedAt.getTime() - startedAt.getTime());

  const masterRunRecord: AgentRunRecord = {
    id: crypto.randomUUID(),
    orchestrationId,
    agentName: 'Master Orchestrator',
    status: errors.length > 0 && createdOrders.length === 0 ? 'Failed' : 'Completed',
    currentTask:
      options.reason || `Coordinated ${targetRequests.length} relief request(s) across 6 agents`,
    startedAt: startedAt.toISOString(),
    completedAt: completedAt.toISOString(),
    durationMs,
    inputSummary: {
      requestsEvaluated: targetRequests.length,
      reason: options.reason || 'Standard mission coordination',
    },
    outputSummary: {
      ordersCreated: createdOrders.length,
      unfulfilledRequests: unfulfilledRequestIds.length,
      weatherHighestRisk: weatherResult.highestRisk,
    },
    decisions:
      decisions.length > 0
        ? decisions
        : ['No pending unallocated relief requests required dispatch.'],
    errors,
    usedGemini: false,
    aiFallbackReason: null,
    dataSource: 'simulated',
  };

  store.recordAgentRun(masterRunRecord);
  store.addAuditLog(
    options.actorEmail,
    'coordinator',
    'ORCHESTRATOR_EXECUTED',
    'orchestration',
    orchestrationId,
    {
      requestsEvaluated: targetRequests.length,
      ordersCreated: createdOrders.length,
      unfulfilledRequests: unfulfilledRequestIds.length,
    }
  );

  return {
    orchestrationId,
    processedRequestCount: targetRequests.length,
    createdOrders,
    unfulfilledRequestIds,
    weatherHighestRisk: weatherResult.highestRisk,
    durationMs,
    masterRunRecord,
  };
}

/**
 * Reoptimizes delayed/failed orders or newly affected routes/suppliers/vehicles.
 */
export async function reoptimizeDelayedOperations(
  store: ResqGridStore,
  actorEmail: string,
  triggerReason: string
): Promise<OrchestrationSummary> {
  // Release delayed or failed orders so the orchestrator can re-route or re-source them
  const disruptedOrders = store.orders.filter((o) => o.status === 'Delayed' || o.status === 'Failed');

  for (const order of disruptedOrders) {
    updateDeliveryOrderStatus(
      store,
      order.id,
      'Cancelled',
      `Cancelled for autonomous reoptimization: ${triggerReason}`,
      actorEmail
    );
  }

  store.recordAgentMessage({
    orchestrationId: crypto.randomUUID(),
    fromAgent: 'Master Orchestrator',
    toAgent: 'Optimization Agent',
    messageType: 'reoptimization',
    summary: `Reoptimization triggered (${triggerReason}). Re-evaluating ${disruptedOrders.length} disrupted order(s) and all pending requests.`,
    payload: { disruptedOrdersCount: disruptedOrders.length, triggerReason },
  });

  return runMasterOrchestrator(store, {
    actorEmail,
    reason: `Reoptimization: ${triggerReason}`,
  });
}
