import crypto from 'node:crypto';
import type { ResqGridStore } from '../database/store.ts';
import type { AgentRunRecord, DeliveryOrder, OrderStatus, SupplyRequest } from '../types/domain.ts';
import type { ValidatedAllocationPlan } from './optimizationAgent.ts';

export interface DeliveryExecutionResult {
  order: DeliveryOrder | null;
  runRecord: AgentRunRecord;
}

export function runDeliveryOperationsAgent(
  store: ResqGridStore,
  orchestrationId: string,
  request: SupplyRequest,
  plan: ValidatedAllocationPlan,
  actorEmail: string
): DeliveryExecutionResult {
  const startedAt = new Date();
  const decisions: string[] = [];
  const errors: string[] = [];

  const orderId = crypto.randomUUID();
  const orderCode = store.nextOrderCode();
  let reservedInventory = false;
  let assignedVehicle = false;

  try {
    // 1. Atomic stock reservation (prevents negative stock & duplicate reservations)
    store.reserveInventoryAtomically({
      inventoryId: plan.supplierCandidate.inventory.id,
      orderId,
      quantity: plan.allocatedQuantity,
      actor: actorEmail,
      reason: `Reserved for ${orderCode} (${request.title})`,
    });
    reservedInventory = true;
    decisions.push(
      `Reserved ${plan.allocatedQuantity} ${request.unit} from ${plan.supplierCandidate.supplier.name}.`
    );

    // 2. Safe atomic vehicle assignment (prevents double booking & capacity violations)
    store.assignVehicleSafely({
      vehicleId: plan.vehicleCandidate.vehicle.id,
      orderId,
      missionId: request.missionId,
      requiredUnits: plan.allocatedQuantity,
      requiredWeightKg: plan.requiredWeightKg,
    });
    assignedVehicle = true;
    decisions.push(
      `Assigned ${plan.vehicleCandidate.vehicle.vehicleCode} (${plan.vehicleCandidate.vehicle.vehicleType}) to ${orderCode}.`
    );

    // 3. Position vehicle at supplier staging & mark dispatched (simulated)
    const now = new Date();
    const eta = new Date(now.getTime() + plan.route.durationMinutes * 60_000).toISOString();
    const vehicle = plan.vehicleCandidate.vehicle;
    vehicle.currentLat = plan.supplierCandidate.supplier.lat;
    vehicle.currentLng = plan.supplierCandidate.supplier.lng;
    vehicle.availability = 'in_transit';
    vehicle.deliveryStatus = 'Dispatched — Simulated';
    vehicle.lastUpdated = now.toISOString();

    const order: DeliveryOrder = {
      id: orderId,
      orderCode,
      organizationId: request.organizationId,
      missionId: request.missionId,
      requestId: request.id,
      requestTitle: request.title,
      supplierId: plan.supplierCandidate.supplier.id,
      supplierName: plan.supplierCandidate.supplier.name,
      category: request.category,
      quantity: plan.allocatedQuantity,
      unit: request.unit,
      vehicleId: vehicle.id,
      vehicleCode: vehicle.vehicleCode,
      destinationCenterId: request.reliefCenterId,
      destinationName: request.reliefCenterName,
      destinationLat: request.lat,
      destinationLng: request.lng,
      originLat: plan.supplierCandidate.supplier.lat,
      originLng: plan.supplierCandidate.supplier.lng,
      route: plan.route,
      status: 'Dispatched — Simulated',
      progressPercent: 12,
      estimatedArrival: eta,
      lastUpdate: now.toISOString(),
      delayReason: null,
      isSimulated: true,
      optimizationRunId: plan.optimizationRecord.id,
      trackingEvents: [
        {
          timestamp: now.toISOString(),
          status: 'Stock Reserved',
          note: `Atomically reserved ${plan.allocatedQuantity} ${request.unit} at ${plan.supplierCandidate.supplier.name}.`,
        },
        {
          timestamp: now.toISOString(),
          status: 'Vehicle Assigned',
          note: `Assigned ${vehicle.vehicleCode} (${vehicle.vehicleType}).`,
        },
        {
          timestamp: now.toISOString(),
          status: 'Dispatched — Simulated',
          note: `Simulated dispatch initiated along ${plan.route.routeLabel} (${plan.route.distanceKm} km, ~${plan.route.durationMinutes} min).`,
        },
      ],
    };

    store.orders.unshift(order);

    // Update supply request allocation state
    request.allocatedQuantity += plan.allocatedQuantity;
    request.status =
      request.allocatedQuantity >= request.requiredQuantity ? 'in_transit' : 'allocated';
    request.updatedAt = now.toISOString();

    store.addAuditLog(actorEmail, 'coordinator', 'DELIVERY_ORDER_DISPATCHED', 'supply_order', order.id, {
      orderCode,
      supplier: order.supplierName,
      vehicle: order.vehicleCode,
      quantity: order.quantity,
      category: order.category,
      simulated: true,
    });

    store.addNotification(
      `Simulated Dispatch Created: ${orderCode}`,
      `${order.quantity} ${order.unit} of ${order.category} dispatched via ${order.vehicleCode} from ${order.supplierName} to ${order.destinationName}.`,
      'success',
      'delivery',
      'simulated'
    );

    const completedAt = new Date();
    const runRecord: AgentRunRecord = {
      id: crypto.randomUUID(),
      orchestrationId,
      agentName: 'Delivery Operations Agent',
      status: 'Completed',
      currentTask: `Created simulated delivery order ${orderCode}`,
      startedAt: startedAt.toISOString(),
      completedAt: completedAt.toISOString(),
      durationMs: Math.max(1, completedAt.getTime() - startedAt.getTime()),
      inputSummary: {
        requestId: request.id,
        supplierId: plan.supplierCandidate.supplier.id,
        vehicleId: plan.vehicleCandidate.vehicle.id,
        quantity: plan.allocatedQuantity,
      },
      outputSummary: {
        orderId: order.id,
        orderCode: order.orderCode,
        status: order.status,
        estimatedArrival: order.estimatedArrival,
      },
      decisions,
      errors: [],
      usedGemini: false,
      aiFallbackReason: null,
      dataSource: 'simulated',
    };

    store.recordAgentRun(runRecord);
    return { order, runRecord };
  } catch (err) {
    // Roll back partial side effects cleanly
    if (reservedInventory) {
      store.releaseInventoryAtomically({
        supplierId: plan.supplierCandidate.supplier.id,
        category: request.category,
        orderId,
        quantity: plan.allocatedQuantity,
        actor: actorEmail,
        reason: 'Rollback after delivery dispatch error',
      });
    }
    if (assignedVehicle) {
      store.releaseVehicle(plan.vehicleCandidate.vehicle.id);
    }

    const msg = err instanceof Error ? err.message : 'Delivery order creation failed';
    errors.push(msg);

    const completedAt = new Date();
    const runRecord: AgentRunRecord = {
      id: crypto.randomUUID(),
      orchestrationId,
      agentName: 'Delivery Operations Agent',
      status: 'Failed',
      currentTask: `Failed creating simulated order for "${request.title}"`,
      startedAt: startedAt.toISOString(),
      completedAt: completedAt.toISOString(),
      durationMs: Math.max(1, completedAt.getTime() - startedAt.getTime()),
      inputSummary: { requestId: request.id },
      outputSummary: { rolledBack: true },
      decisions,
      errors,
      usedGemini: false,
      aiFallbackReason: null,
      dataSource: 'simulated',
    };
    store.recordAgentRun(runRecord);
    return { order: null, runRecord };
  }
}

export function updateDeliveryOrderStatus(
  store: ResqGridStore,
  orderId: string,
  newStatus: OrderStatus,
  note: string,
  actorEmail: string
): DeliveryOrder {
  const order = store.orders.find((o) => o.id === orderId);
  if (!order) {
    throw new Error(`Order ${orderId} not found.`);
  }

  const now = new Date().toISOString();
  order.status = newStatus;
  order.lastUpdate = now;
  order.trackingEvents.unshift({ timestamp: now, status: newStatus, note });

  const vehicle = store.vehicles.find((v) => v.id === order.vehicleId);
  const req = store.requests.find((r) => r.id === order.requestId);

  if (newStatus === 'In Transit — Simulated') {
    order.progressPercent = Math.max(order.progressPercent, 50);
    if (vehicle) {
      vehicle.availability = 'in_transit';
      vehicle.deliveryStatus = 'In Transit — Simulated';
    }
  } else if (newStatus === 'Delivered — Simulated') {
    order.progressPercent = 100;
    if (vehicle) {
      vehicle.currentLat = order.destinationLat;
      vehicle.currentLng = order.destinationLng;
      store.releaseVehicle(vehicle.id, 'Delivered — Returning to Standby');
    }
    if (req && req.allocatedQuantity >= req.requiredQuantity) {
      req.status = 'fulfilled';
      req.updatedAt = now;
    }
  } else if (newStatus === 'Delayed') {
    order.delayReason = note;
    if (req && req.status !== 'fulfilled') {
      req.status = 'delayed';
      req.updatedAt = now;
    }
    if (vehicle) {
      vehicle.deliveryStatus = 'Delayed — Reroute Pending';
    }
  } else if (newStatus === 'Failed' || newStatus === 'Cancelled') {
    order.delayReason = note;
    store.releaseInventoryAtomically({
      supplierId: order.supplierId,
      category: order.category,
      orderId: order.id,
      quantity: order.quantity,
      actor: actorEmail,
      reason: `Released stock after order ${newStatus.toLowerCase()}`,
    });
    if (vehicle) {
      store.releaseVehicle(vehicle.id, 'Standby — Released');
    }
    if (req) {
      req.allocatedQuantity = Math.max(0, req.allocatedQuantity - order.quantity);
      if (req.status !== 'cancelled') {
        req.status = 'pending';
      }
      req.updatedAt = now;
    }
  }

  store.addAuditLog(actorEmail, 'dispatcher', 'ORDER_STATUS_UPDATED', 'supply_order', order.id, {
    orderCode: order.orderCode,
    status: newStatus,
    note,
  });

  return order;
}
