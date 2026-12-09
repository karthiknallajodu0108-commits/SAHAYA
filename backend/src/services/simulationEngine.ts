import crypto from 'node:crypto';
import type { ResqGridStore } from '../database/store.ts';
import {
  reoptimizeDelayedOperations,
  runMasterOrchestrator,
} from '../orchestrator/masterOrchestrator.ts';
import { updateDeliveryOrderStatus } from '../agents/deliveryAgent.ts';
import { evaluateRouteHazards } from './geoService.ts';

export type DynamicEventType =
  | 'supplier_unavailable'
  | 'vehicle_unavailable'
  | 'route_hazard'
  | 'increased_demand'
  | 'delivery_delay';

let simulationInterval: ReturnType<typeof setInterval> | null = null;

function interpolatePosition(geometry: [number, number][], progressPct: number): [number, number] {
  if (!geometry || geometry.length === 0) return [16.5062, 80.648];
  if (geometry.length === 1) return geometry[0];
  const clamped = Math.max(0, Math.min(100, progressPct)) / 100;
  const exactIndex = clamped * (geometry.length - 1);
  const idx = Math.floor(exactIndex);
  const nextIdx = Math.min(geometry.length - 1, idx + 1);
  const frac = exactIndex - idx;
  const [lat1, lng1] = geometry[idx];
  const [lat2, lng2] = geometry[nextIdx];
  return [
    Number((lat1 + (lat2 - lat1) * frac).toFixed(5)),
    Number((lng1 + (lng2 - lng1) * frac).toFixed(5)),
  ];
}

export function advanceSimulationTick(store: ResqGridStore, actorEmail = 'simulation@resqgrid.local'): void {
  if (store.simulation.status !== 'running') return;

  store.simulation.tickCount += 1;
  const now = new Date().toISOString();
  store.simulation.lastTickAt = now;

  const activeOrders = store.orders.filter(
    (o) => o.status === 'Dispatched — Simulated' || o.status === 'In Transit — Simulated'
  );

  for (const order of activeOrders) {
    const nextProgress = Math.min(100, order.progressPercent + 18);
    order.progressPercent = nextProgress;
    order.lastUpdate = now;

    const [lat, lng] = interpolatePosition(order.route.geometry, nextProgress);
    const vehicle = store.vehicles.find((v) => v.id === order.vehicleId);
    if (vehicle) {
      vehicle.currentLat = lat;
      vehicle.currentLng = lng;
      vehicle.fuelPercent = Math.max(15, vehicle.fuelPercent - 2);
      vehicle.lastUpdated = now;
    }

    if (nextProgress >= 100) {
      updateDeliveryOrderStatus(
        store,
        order.id,
        'Delivered — Simulated',
        `Simulated delivery completed at ${order.destinationName} (${order.quantity} ${order.unit}).`,
        actorEmail
      );
      store.addNotification(
        `Simulated Delivery Completed: ${order.orderCode}`,
        `${order.vehicleCode} delivered ${order.quantity} ${order.unit} of ${order.category} to ${order.destinationName}.`,
        'success',
        'delivery',
        'simulated'
      );
    } else if (order.status === 'Dispatched — Simulated' && nextProgress >= 28) {
      order.status = 'In Transit — Simulated';
      order.trackingEvents.unshift({
        timestamp: now,
        status: 'In Transit — Simulated',
        note: `Simulated GPS progress: ${nextProgress}% complete along ${order.route.routeLabel}.`,
      });
      if (vehicle) {
        vehicle.deliveryStatus = `In Transit — Simulated (${nextProgress}%)`;
      }
    } else if (vehicle) {
      vehicle.deliveryStatus = `In Transit — Simulated (${nextProgress}%)`;
    }
  }

  // Check if all pending requests are fulfilled and all orders delivered
  const remainingWork =
    store.requests.some(
      (r) => r.status !== 'cancelled' && r.status !== 'fulfilled'
    ) ||
    store.orders.some(
      (o) => o.status === 'Dispatched — Simulated' || o.status === 'In Transit — Simulated'
    );

  if (!remainingWork && store.orders.length > 0) {
    store.simulation.status = 'completed';
    stopSimulationTimer();
    store.addNotification(
      'Flood Simulation Wave Completed (Simulated)',
      'All dispatched simulated relief orders have reached their relief centers. You can trigger dynamic events or Run Again.',
      'success',
      'simulation',
      'simulated'
    );
  }
}

function stopSimulationTimer(): void {
  if (simulationInterval) {
    clearInterval(simulationInterval);
    simulationInterval = null;
  }
}

export async function startSimulation(
  store: ResqGridStore,
  actorEmail: string,
  useSimulatedWeather = true
) {
  store.simulation.useSimulatedWeather = useSimulatedWeather;
  store.simulation.status = 'running';
  store.simulation.startedAt = store.simulation.startedAt || new Date().toISOString();

  const orchResult = await runMasterOrchestrator(store, {
    actorEmail,
    reason: 'Flood Emergency Simulation Start',
  });

  stopSimulationTimer();
  simulationInterval = setInterval(() => {
    advanceSimulationTick(store, actorEmail);
  }, 3500);

  return { simulation: store.simulation, orchestration: orchResult };
}

export function pauseSimulation(store: ResqGridStore) {
  if (store.simulation.status === 'running') {
    store.simulation.status = 'paused';
  }
  stopSimulationTimer();
  return store.simulation;
}

export function resumeSimulation(store: ResqGridStore, actorEmail: string) {
  if (store.simulation.status === 'paused' || store.simulation.status === 'idle') {
    store.simulation.status = 'running';
    stopSimulationTimer();
    simulationInterval = setInterval(() => {
      advanceSimulationTick(store, actorEmail);
    }, 3500);
  }
  return store.simulation;
}

export function resetSimulation(store: ResqGridStore, actorEmail: string) {
  stopSimulationTimer();
  store.resetOperationalScenario();
  store.addAuditLog(actorEmail, 'coordinator', 'SIMULATION_RESET', 'simulation', 'flood-scenario', {
    resetAt: new Date().toISOString(),
  });
  return store.simulation;
}

export async function runSimulationAgain(store: ResqGridStore, actorEmail: string) {
  resetSimulation(store, actorEmail);
  return startSimulation(store, actorEmail, true);
}

export async function triggerDynamicSimulationEvent(
  store: ResqGridStore,
  eventType: DynamicEventType,
  actorEmail: string
) {
  const now = new Date().toISOString();
  let title = '';
  let description = '';

  if (eventType === 'supplier_unavailable') {
    const targetSupplier =
      store.suppliers.find((s) => s.availabilityStatus === 'available') || store.suppliers[0];
    targetSupplier.availabilityStatus = 'unavailable';
    title = `Supplier Offline: ${targetSupplier.name}`;
    description = `${targetSupplier.name} (${targetSupplier.code}) lost power and loading dock access during storm surge. Active orders from this supplier are flagged for reoptimization.`;

    const affectedOrders = store.orders.filter(
      (o) =>
        o.supplierId === targetSupplier.id &&
        (o.status === 'Dispatched — Simulated' || o.status === 'In Transit — Simulated')
    );
    for (const o of affectedOrders) {
      updateDeliveryOrderStatus(store, o.id, 'Delayed', description, actorEmail);
    }
  } else if (eventType === 'vehicle_unavailable') {
    const targetOrder = store.orders.find(
      (o) => o.status === 'Dispatched — Simulated' || o.status === 'In Transit — Simulated'
    );
    const targetVehicle = targetOrder
      ? store.vehicles.find((v) => v.id === targetOrder.vehicleId)
      : store.vehicles.find((v) => v.availability === 'available');

    if (targetVehicle) {
      targetVehicle.availability = 'unavailable';
      targetVehicle.deliveryStatus = 'Mechanical Fault — Offline (Simulated)';
      title = `Vehicle Out of Service: ${targetVehicle.vehicleCode}`;
      description = `${targetVehicle.name} reported a drivetrain fault in standing water and cannot continue delivery. Reallocating remaining fleet.`;
      if (targetOrder) {
        updateDeliveryOrderStatus(store, targetOrder.id, 'Delayed', description, actorEmail);
      }
    } else {
      title = 'Vehicle Availability Event';
      description = 'Fleet stress event logged; evaluating backup vehicle assignments.';
    }
  } else if (eventType === 'route_hazard') {
    const activeOrder = store.orders.find(
      (o) => o.status === 'Dispatched — Simulated' || o.status === 'In Transit — Simulated'
    );
    const midPoint: [number, number] = activeOrder
      ? interpolatePosition(activeOrder.route.geometry, 55)
      : [16.5145, 80.6085];

    const hazard = {
      id: crypto.randomUUID(),
      organizationId: store.getDefaultOrganizationId(),
      title: 'Kanakadurga Flyover / NH-65 Flash Flood Closure (Simulated)',
      hazardType: 'bridge_closure' as const,
      severity: 'high' as const,
      lat: midPoint[0],
      lng: midPoint[1],
      radiusMeters: 900,
      description:
        'Dynamic simulation event: rising Krishna river water closed primary arterial bridge. Route Intelligence Agent recalculating bypass routes.',
      reportedBy: 'Flood Simulation Controller',
      active: true,
      reportedAt: now,
      dataSource: 'simulated' as const,
    };
    store.roadHazards.unshift(hazard);
    title = hazard.title;
    description = hazard.description;

    for (const o of store.orders) {
      if (o.status === 'Dispatched — Simulated' || o.status === 'In Transit — Simulated') {
        const warnings = evaluateRouteHazards(o.route.geometry, [hazard]);
        if (warnings.length > 0) {
          o.route.hazardWarnings.push(...warnings);
          updateDeliveryOrderStatus(
            store,
            o.id,
            'Delayed',
            `Route intersects newly reported hazard: ${hazard.title}`,
            actorEmail
          );
        }
      }
    }
  } else if (eventType === 'increased_demand') {
    const center = store.reliefCenters[0];
    const urgentReq = {
      id: `req-surge-${Date.now().toString().slice(-4)}`,
      organizationId: store.getDefaultOrganizationId(),
      missionId: store.missions[0].id,
      title: 'Evacuee Surge — Urgent Blankets & Drinking Water',
      emergencyType: 'Severe Flooding',
      reliefCenterId: center.id,
      reliefCenterName: center.name,
      location: center.address,
      lat: center.lat,
      lng: center.lng,
      priority: 'critical' as const,
      category: 'Blankets' as const,
      requiredQuantity: 280,
      allocatedQuantity: 0,
      unit: 'thermal packs',
      deadline: new Date(Date.now() + 2 * 3600_000).toISOString(),
      instructions:
        'Dynamic demand spike: 110 additional flood evacuees arrived at Ajit Singh Nagar Flood Relief Center.',
      status: 'pending' as const,
      createdAt: now,
      updatedAt: now,
      dataSource: 'simulated' as const,
    };
    store.requests.unshift(urgentReq);
    center.currentOccupancy = Math.min(center.capacity, center.currentOccupancy + 85);
    center.status = 'critical_need';
    title = 'Evacuee Surge Demand Spike (+280 Blankets)';
    description = `New critical relief request injected for ${center.name}; Master Orchestrator allocating immediately.`;
  } else if (eventType === 'delivery_delay') {
    const activeOrder = store.orders.find(
      (o) => o.status === 'Dispatched — Simulated' || o.status === 'In Transit — Simulated'
    );
    if (activeOrder) {
      title = `Delivery Delay Reported: ${activeOrder.orderCode}`;
      description = `${activeOrder.vehicleCode} encountered downed utility lines and heavy runoff congestion en route to ${activeOrder.destinationName}.`;
      updateDeliveryOrderStatus(store, activeOrder.id, 'Delayed', description, actorEmail);
    } else {
      title = 'Simulated Transit Delay';
      description = 'Delay condition logged; orchestrator scanning pending requests for backup dispatch.';
    }
  }

  store.addNotification(title, description, 'warning', 'simulation', 'simulated');

  // Trigger real multi-agent reoptimization immediately
  const reopt = await reoptimizeDelayedOperations(store, actorEmail, title);

  const eventRecord = {
    id: crypto.randomUUID(),
    type: eventType,
    title,
    description,
    triggeredAt: now,
    reoptimized: reopt.createdOrders.length > 0 || reopt.processedRequestCount > 0,
  };
  store.simulation.activeEvents.unshift(eventRecord);

  return { event: eventRecord, reoptimization: reopt, simulation: store.simulation };
}
