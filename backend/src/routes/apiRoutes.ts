import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { store } from '../database/store.ts';
import {
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import {
  reoptimizeDelayedOperations,
  runMasterOrchestrator,
} from '../orchestrator/masterOrchestrator.ts';
import { runWeatherIntelligenceAgent } from '../agents/weatherAgent.ts';
import { updateDeliveryOrderStatus } from '../agents/deliveryAgent.ts';
import { calculateOsrmCandidateRoutes, geocodeAddressNominatim } from '../services/geoService.ts';
import {
  pauseSimulation,
  resetSimulation,
  resumeSimulation,
  runSimulationAgain,
  startSimulation,
  triggerDynamicSimulationEvent,
} from '../services/simulationEngine.ts';
import { getSystemConfigStatus } from '../utils/env.ts';
import type { OrderStatus, ResourceCategory, VehicleType } from '../types/domain.ts';

const RESOURCE_CAT_ENUM = z.enum([
  'Drinking water',
  'Food',
  'Medical supplies',
  'Emergency kits',
  'Blankets',
  'Hygiene supplies',
  'Rescue equipment',
]);

const createRequestSchema = z.object({
  title: z.string().min(3).max(160),
  emergencyType: z.string().min(2).max(80),
  reliefCenterId: z.string().min(1),
  location: z.string().min(2).max(200).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  priority: z.enum(['critical', 'high', 'medium', 'low']),
  category: RESOURCE_CAT_ENUM,
  requiredQuantity: z.number().int().min(1).max(100000),
  unit: z.string().min(1).max(40).optional(),
  deadline: z.string().min(4),
  instructions: z.string().max(500).optional(),
});

const updateRequestSchema = z.object({
  title: z.string().min(3).max(160).optional(),
  priority: z.enum(['critical', 'high', 'medium', 'low']).optional(),
  requiredQuantity: z.number().int().min(1).max(100000).optional(),
  deadline: z.string().optional(),
  instructions: z.string().max(500).optional(),
  status: z
    .enum(['pending', 'planning', 'allocated', 'in_transit', 'fulfilled', 'delayed', 'cancelled'])
    .optional(),
});

const createSupplierSchema = z.object({
  name: z.string().min(2).max(160),
  code: z.string().min(2).max(32),
  address: z.string().min(3).max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  availabilityStatus: z.enum(['available', 'limited', 'unavailable']),
  maxDailyDispatchUnits: z.number().int().min(1).max(100000),
  leadTimeMinutes: z.number().int().min(5).max(1440),
  contactName: z.string().min(2).max(100),
  contactPhone: z.string().min(3).max(40),
});

const adjustInventorySchema = z.object({
  delta: z.number().int().min(-50000).max(50000),
  reason: z.string().min(2).max(240),
});

const addInventoryItemSchema = z.object({
  supplierId: z.string().min(1),
  category: RESOURCE_CAT_ENUM,
  unit: z.string().min(1).max(40),
  totalQuantity: z.number().int().min(0).max(100000),
  reorderThreshold: z.number().int().min(0).max(50000),
  unitWeightKg: z.number().positive().max(500),
});

const createVehicleSchema = z.object({
  vehicleCode: z.string().min(2).max(32),
  name: z.string().min(2).max(120),
  vehicleType: z.enum([
    'High-Clearance 4x4 Truck',
    'Refrigerated Medical Van',
    'Heavy Cargo Carrier',
    'Utility Relief Van',
    'Amphibious Rescue Truck',
    'Rapid Response SUV',
  ]),
  capacityUnits: z.number().int().min(10).max(10000),
  maxPayloadKg: z.number().int().min(100).max(50000),
  baseLocation: z.string().min(2).max(160),
  currentLat: z.number().min(-90).max(90),
  currentLng: z.number().min(-180).max(180),
});

const createHazardSchema = z.object({
  title: z.string().min(3).max(160),
  hazardType: z.enum(['flooded_road', 'bridge_closure', 'debris', 'landslide', 'power_line']),
  severity: z.enum(['high', 'medium', 'low']),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusMeters: z.number().int().min(50).max(25000),
  description: z.string().min(3).max(400),
});

const routeCalcSchema = z.object({
  originLat: z.number().min(-90).max(90),
  originLng: z.number().min(-180).max(180),
  destinationLat: z.number().min(-90).max(90),
  destinationLng: z.number().min(-180).max(180),
});

const orderStatusSchema = z.object({
  status: z.enum([
    'Pending',
    'Planning',
    'Stock Reserved',
    'Vehicle Assigned',
    'Dispatched — Simulated',
    'In Transit — Simulated',
    'Delivered — Simulated',
    'Delayed',
    'Failed',
    'Cancelled',
  ]),
  note: z.string().min(2).max(300),
});

const createReliefCenterSchema = z.object({
  name: z.string().min(2).max(160),
  code: z.string().min(2).max(32),
  address: z.string().min(3).max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  capacity: z.number().int().min(10).max(50000),
  currentOccupancy: z.number().int().min(0).max(50000),
  contactName: z.string().min(2).max(100),
  contactPhone: z.string().min(3).max(40),
  elevationMeters: z.number().min(-100).max(6000),
});

const createSosSchema = z.object({
  callerName: z.string().min(2).max(120),
  locationText: z.string().min(3).max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  peopleAffected: z.number().int().min(1).max(10000),
  urgency: z.enum(['critical', 'high', 'medium', 'low']),
  description: z.string().min(4).max(500),
});

const defaultUnitForCategory: Record<ResourceCategory, string> = {
  'Drinking water': 'cases (24L)',
  Food: 'ration packs',
  'Medical supplies': 'trauma kits',
  'Emergency kits': 'family 72h kits',
  Blankets: 'thermal packs',
  'Hygiene supplies': 'sanitation packs',
  'Rescue equipment': 'swift-water gear sets',
};

export function createApiRouter(): Router {
  const router = Router();

  // Public system status (never exposes secrets)
  router.get('/system/status', (_req, res: Response) => {
    res.json(getSystemConfigStatus());
  });

  // Everything below requires valid server-verified authentication
  router.use(requireAuth);

  // Full consolidated workspace state snapshot
  router.get('/workspace', (_req, res: Response) => {
    res.json({
      missions: store.missions,
      reliefCenters: store.reliefCenters,
      suppliers: store.suppliers,
      inventory: store.inventory,
      inventoryTransactions: store.inventoryTransactions.slice(0, 50),
      requests: store.requests,
      vehicles: store.vehicles,
      orders: store.orders,
      roadHazards: store.roadHazards,
      weatherObservations: store.weatherObservations,
      agentRuns: store.agentRuns,
      latestAgents: store.getLatestAgentStatuses(),
      agentMessages: store.agentMessages,
      optimizationResults: store.optimizationResults,
      shelters: store.shelters,
      volunteers: store.volunteers,
      sosRequests: store.sosRequests,
      notifications: store.notifications,
      auditLogs: store.auditLogs.slice(0, 80),
      simulation: store.simulation,
      analytics: store.getAnalyticsSummary(),
      system: getSystemConfigStatus(),
    });
  });

  // ================= RELIEF REQUESTS =================
  router.get('/requests', (_req, res: Response) => {
    res.json({ requests: store.requests });
  });

  router.post(
    '/requests',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = createRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid relief request fields', details: parsed.error.flatten() });
        return;
      }

      const center = store.reliefCenters.find((c) => c.id === parsed.data.reliefCenterId);
      if (!center) {
        res.status(404).json({ error: 'Selected relief center not found.' });
        return;
      }

      const now = new Date().toISOString();
      const created = {
        id: `req-${crypto.randomUUID().slice(0, 8)}`,
        organizationId: req.user!.organizationId,
        missionId: store.missions[0]?.id || 'default-mission',
        title: parsed.data.title.trim(),
        emergencyType: parsed.data.emergencyType.trim(),
        reliefCenterId: center.id,
        reliefCenterName: center.name,
        location: parsed.data.location?.trim() || center.address,
        lat: parsed.data.lat ?? center.lat,
        lng: parsed.data.lng ?? center.lng,
        priority: parsed.data.priority,
        category: parsed.data.category,
        requiredQuantity: parsed.data.requiredQuantity,
        allocatedQuantity: 0,
        unit: parsed.data.unit?.trim() || defaultUnitForCategory[parsed.data.category],
        deadline: parsed.data.deadline,
        instructions: parsed.data.instructions?.trim() || '',
        status: 'pending' as const,
        createdAt: now,
        updatedAt: now,
        dataSource: 'database' as const,
      };

      store.requests.unshift(created);
      store.addNotification(
        `New Relief Request: ${created.title}`,
        `${created.requiredQuantity} ${created.unit} of ${created.category} (${created.priority.toUpperCase()} priority) for ${center.name}.`,
        created.priority === 'critical' ? 'critical' : 'info',
        'orchestrator',
        'database'
      );
      store.addAuditLog(req.user!.email, req.user!.role, 'REQUEST_CREATED', 'supply_request', created.id, {
        category: created.category,
        quantity: created.requiredQuantity,
      });

      res.status(201).json({ request: created });
    }
  );

  router.patch(
    '/requests/:id',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = updateRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid request update', details: parsed.error.flatten() });
        return;
      }
      const target = store.requests.find((r) => r.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Relief request not found.' });
        return;
      }

      if (parsed.data.title !== undefined) target.title = parsed.data.title.trim();
      if (parsed.data.priority !== undefined) target.priority = parsed.data.priority;
      if (parsed.data.requiredQuantity !== undefined) {
        if (parsed.data.requiredQuantity < target.allocatedQuantity) {
          res.status(400).json({
            error: `Required quantity cannot be less than already allocated quantity (${target.allocatedQuantity}).`,
          });
          return;
        }
        target.requiredQuantity = parsed.data.requiredQuantity;
      }
      if (parsed.data.deadline !== undefined) target.deadline = parsed.data.deadline;
      if (parsed.data.instructions !== undefined) target.instructions = parsed.data.instructions;
      if (parsed.data.status !== undefined) target.status = parsed.data.status;
      target.updatedAt = new Date().toISOString();

      store.addAuditLog(req.user!.email, req.user!.role, 'REQUEST_UPDATED', 'supply_request', target.id);
      res.json({ request: target });
    }
  );

  router.post(
    '/requests/:id/cancel',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      const target = store.requests.find((r) => r.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Relief request not found.' });
        return;
      }

      // Cancel any non-delivered orders associated with this request and release stock/vehicles
      const relatedOrders = store.orders.filter(
        (o) =>
          o.requestId === target.id &&
          o.status !== 'Delivered — Simulated' &&
          o.status !== 'Cancelled'
      );
      for (const order of relatedOrders) {
        updateDeliveryOrderStatus(
          store,
          order.id,
          'Cancelled',
          'Parent relief request cancelled by operator',
          req.user!.email
        );
      }

      target.status = 'cancelled';
      target.updatedAt = new Date().toISOString();
      store.addAuditLog(req.user!.email, req.user!.role, 'REQUEST_CANCELLED', 'supply_request', target.id);
      res.json({ request: target });
    }
  );

  // ================= MASTER ORCHESTRATOR & AGENTS =================
  router.post(
    '/orchestrator/run',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    async (req: AuthenticatedRequest, res: Response) => {
      const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId : undefined;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 120) : undefined;
      const summary = await runMasterOrchestrator(store, {
        requestId,
        actorEmail: req.user!.email,
        reason,
      });
      res.json({ summary });
    }
  );

  router.post(
    '/orchestrator/reoptimize',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    async (req: AuthenticatedRequest, res: Response) => {
      const reason =
        typeof req.body?.reason === 'string' && req.body.reason.trim()
          ? req.body.reason.trim().slice(0, 140)
          : 'Operator-initiated mission reoptimization';
      const summary = await reoptimizeDelayedOperations(store, req.user!.email, reason);
      res.json({ summary });
    }
  );

  router.get('/agents', (_req, res: Response) => {
    res.json({
      latestAgents: store.getLatestAgentStatuses(),
      agentRuns: store.agentRuns,
      agentMessages: store.agentMessages,
      optimizationResults: store.optimizationResults,
    });
  });

  // ================= SUPPLIERS & INVENTORY =================
  router.post(
    '/suppliers',
    requireRole(['admin', 'coordinator']),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = createSupplierSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid supplier fields', details: parsed.error.flatten() });
        return;
      }
      const created = {
        id: crypto.randomUUID(),
        organizationId: req.user!.organizationId,
        ...parsed.data,
        dataSource: 'database' as const,
      };
      store.suppliers.unshift(created);
      store.addAuditLog(req.user!.email, req.user!.role, 'SUPPLIER_CREATED', 'supplier', created.id);
      res.status(201).json({ supplier: created });
    }
  );

  router.patch(
    '/suppliers/:id/status',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      const status = req.body?.availabilityStatus;
      if (!['available', 'limited', 'unavailable'].includes(status)) {
        res.status(400).json({ error: 'Invalid supplier availability status.' });
        return;
      }
      const sup = store.suppliers.find((s) => s.id === req.params.id);
      if (!sup) {
        res.status(404).json({ error: 'Supplier not found.' });
        return;
      }
      sup.availabilityStatus = status;
      store.addAuditLog(req.user!.email, req.user!.role, 'SUPPLIER_STATUS_UPDATED', 'supplier', sup.id, {
        status,
      });
      res.json({ supplier: sup });
    }
  );

  router.post(
    '/inventory',
    requireRole(['admin', 'coordinator']),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = addInventoryItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid inventory payload', details: parsed.error.flatten() });
        return;
      }
      const sup = store.suppliers.find((s) => s.id === parsed.data.supplierId);
      if (!sup) {
        res.status(404).json({ error: 'Supplier not found.' });
        return;
      }
      const duplicate = store.inventory.find(
        (i) => i.supplierId === sup.id && i.category === parsed.data.category
      );
      if (duplicate) {
        res.status(409).json({
          error: `${sup.name} already tracks ${parsed.data.category}. Adjust existing stock instead.`,
        });
        return;
      }
      const item = {
        id: `inv-${crypto.randomUUID().slice(0, 8)}`,
        supplierId: sup.id,
        supplierName: sup.name,
        category: parsed.data.category,
        unit: parsed.data.unit,
        totalQuantity: parsed.data.totalQuantity,
        reservedQuantity: 0,
        availableQuantity: parsed.data.totalQuantity,
        reorderThreshold: parsed.data.reorderThreshold,
        unitWeightKg: parsed.data.unitWeightKg,
        updatedAt: new Date().toISOString(),
        dataSource: 'database' as const,
      };
      store.inventory.unshift(item);
      res.status(201).json({ item });
    }
  );

  router.patch(
    '/inventory/:id/adjust',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = adjustInventorySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid stock adjustment', details: parsed.error.flatten() });
        return;
      }
      const item = store.inventory.find((i) => i.id === req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Inventory record not found.' });
        return;
      }
      const nextTotal = item.totalQuantity + parsed.data.delta;
      if (nextTotal < item.reservedQuantity) {
        res.status(400).json({
          error: `Adjustment rejected: total stock (${nextTotal}) cannot drop below reserved stock (${item.reservedQuantity}).`,
        });
        return;
      }
      if (nextTotal < 0) {
        res.status(400).json({ error: 'Negative stock is strictly prohibited.' });
        return;
      }

      const prevAvail = item.availableQuantity;
      item.totalQuantity = nextTotal;
      item.availableQuantity = item.totalQuantity - item.reservedQuantity;
      item.updatedAt = new Date().toISOString();

      store.inventoryTransactions.unshift({
        id: crypto.randomUUID(),
        inventoryId: item.id,
        supplierId: item.supplierId,
        orderId: null,
        type: parsed.data.delta >= 0 ? 'restock' : 'adjust',
        quantity: Math.abs(parsed.data.delta),
        previousAvailable: prevAvail,
        newAvailable: item.availableQuantity,
        actor: req.user!.email,
        reason: parsed.data.reason,
        createdAt: item.updatedAt,
      });

      res.json({ item });
    }
  );

  // ================= FLEET & VEHICLES =================
  router.post(
    '/vehicles',
    requireRole(['admin', 'coordinator']),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = createVehicleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid vehicle details', details: parsed.error.flatten() });
        return;
      }
      const created = {
        id: crypto.randomUUID(),
        organizationId: req.user!.organizationId,
        vehicleCode: parsed.data.vehicleCode.trim().toUpperCase(),
        name: parsed.data.name.trim(),
        vehicleType: parsed.data.vehicleType as VehicleType,
        capacityUnits: parsed.data.capacityUnits,
        maxPayloadKg: parsed.data.maxPayloadKg,
        currentLat: parsed.data.currentLat,
        currentLng: parsed.data.currentLng,
        baseLocation: parsed.data.baseLocation.trim(),
        availability: 'available' as const,
        assignedMissionId: null,
        assignedOrderId: null,
        deliveryStatus: 'Standby — Ready',
        fuelPercent: 100,
        isSimulatedPosition: true,
        lastUpdated: new Date().toISOString(),
      };
      store.vehicles.unshift(created);
      store.addAuditLog(req.user!.email, req.user!.role, 'VEHICLE_REGISTERED', 'vehicle', created.id);
      res.status(201).json({ vehicle: created });
    }
  );

  router.patch(
    '/vehicles/:id/availability',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      const availability = req.body?.availability;
      if (!['available', 'maintenance', 'unavailable'].includes(availability)) {
        res.status(400).json({ error: 'Invalid vehicle availability status.' });
        return;
      }
      const veh = store.vehicles.find((v) => v.id === req.params.id);
      if (!veh) {
        res.status(404).json({ error: 'Vehicle not found.' });
        return;
      }
      if (veh.assignedOrderId && availability === 'available') {
        res.status(400).json({ error: 'Cannot set vehicle available while assigned to an active order.' });
        return;
      }
      veh.availability = availability;
      veh.deliveryStatus =
        availability === 'available'
          ? 'Standby — Ready'
          : availability === 'maintenance'
            ? 'Scheduled Maintenance'
            : 'Offline / Unavailable';
      veh.lastUpdated = new Date().toISOString();
      res.json({ vehicle: veh });
    }
  );

  // ================= ROUTES, HAZARDS & GEOCODING =================
  router.post('/routes/calculate', async (req: AuthenticatedRequest, res: Response) => {
    const parsed = routeCalcSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid coordinates for route calculation.' });
      return;
    }
    const result = await calculateOsrmCandidateRoutes(
      parsed.data.originLat,
      parsed.data.originLng,
      parsed.data.destinationLat,
      parsed.data.destinationLng,
      store.roadHazards
    );
    res.json(result);
  });

  router.get('/geocode', async (req: AuthenticatedRequest, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    if (!q.trim()) {
      res.status(400).json({ error: 'Query parameter q is required.' });
      return;
    }
    const result = await geocodeAddressNominatim(q);
    if (!result) {
      res.status(404).json({ error: 'No matching location found via Nominatim.' });
      return;
    }
    res.json(result);
  });

  router.post(
    '/hazards',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = createHazardSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid hazard details', details: parsed.error.flatten() });
        return;
      }
      const created = {
        id: crypto.randomUUID(),
        organizationId: req.user!.organizationId,
        ...parsed.data,
        reportedBy: req.user!.fullName,
        active: true,
        reportedAt: new Date().toISOString(),
        dataSource: 'database' as const,
      };
      store.roadHazards.unshift(created);
      store.addNotification(
        `Road Hazard Logged: ${created.title}`,
        `${created.hazardType.replace('_', ' ')} (${created.severity} severity) reported by ${created.reportedBy}.`,
        created.severity === 'high' ? 'critical' : 'warning',
        'delivery',
        'database'
      );
      res.status(201).json({ hazard: created });
    }
  );

  router.patch(
    '/hazards/:id/toggle',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      const hazard = store.roadHazards.find((h) => h.id === req.params.id);
      if (!hazard) {
        res.status(404).json({ error: 'Hazard not found.' });
        return;
      }
      hazard.active = !hazard.active;
      res.json({ hazard });
    }
  );

  // ================= DELIVERY ORDERS =================
  router.patch(
    '/orders/:id/status',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = orderStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid order status payload.' });
        return;
      }
      try {
        const updated = updateDeliveryOrderStatus(
          store,
          req.params.id,
          parsed.data.status as OrderStatus,
          parsed.data.note,
          req.user!.email
        );
        res.json({ order: updated });
      } catch (err) {
        res.status(404).json({ error: err instanceof Error ? err.message : 'Order update failed' });
      }
    }
  );

  // ================= WEATHER INTELLIGENCE =================
  router.post('/weather/refresh', async (req: AuthenticatedRequest, res: Response) => {
    if (typeof req.body?.useSimulatedWeather === 'boolean') {
      store.simulation.useSimulatedWeather = req.body.useSimulatedWeather;
    }
    const result = await runWeatherIntelligenceAgent(store, crypto.randomUUID());
    res.json({
      observations: result.observations,
      highestRisk: result.highestRisk,
      operationalSummary: result.operationalSummary,
      useSimulatedWeather: store.simulation.useSimulatedWeather,
    });
  });

  // ================= SHELTERS, RELIEF CENTERS, VOLUNTEERS & SOS =================
  router.post(
    '/relief-centers',
    requireRole(['admin', 'coordinator']),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = createReliefCenterSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid relief center fields', details: parsed.error.flatten() });
        return;
      }
      const created = {
        id: crypto.randomUUID(),
        organizationId: req.user!.organizationId,
        ...parsed.data,
        status:
          parsed.data.currentOccupancy >= parsed.data.capacity * 0.9
            ? ('at_capacity' as const)
            : ('operational' as const),
        dataSource: 'database' as const,
      };
      store.reliefCenters.push(created);
      res.status(201).json({ reliefCenter: created });
    }
  );

  router.post(
    '/sos',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = createSosSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid SOS intake payload' });
        return;
      }
      const created = {
        id: `sos-${crypto.randomUUID().slice(0, 6)}`,
        ...parsed.data,
        status: 'open' as const,
        createdAt: new Date().toISOString(),
        dataSource: 'database' as const,
      };
      store.sosRequests.unshift(created);
      store.addNotification(
        `SOS Logged: ${created.callerName}`,
        `${created.peopleAffected} people affected near ${created.locationText}.`,
        created.urgency === 'critical' ? 'critical' : 'warning',
        'orchestrator',
        'database'
      );
      res.status(201).json({ sos: created });
    }
  );

  router.patch(
    '/sos/:id/status',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      const status = req.body?.status;
      if (!['open', 'triaged', 'linked_to_request', 'resolved'].includes(status)) {
        res.status(400).json({ error: 'Invalid SOS status.' });
        return;
      }
      const sos = store.sosRequests.find((s) => s.id === req.params.id);
      if (!sos) {
        res.status(404).json({ error: 'SOS request not found.' });
        return;
      }
      sos.status = status;
      res.json({ sos });
    }
  );

  // ================= NOTIFICATIONS =================
  router.patch('/notifications/:id/read', (req: AuthenticatedRequest, res: Response) => {
    const n = store.notifications.find((item) => item.id === req.params.id);
    if (!n) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    n.read = true;
    res.json({ notification: n });
  });

  router.post('/notifications/mark-all-read', (_req, res: Response) => {
    for (const n of store.notifications) {
      n.read = true;
    }
    res.json({ ok: true });
  });

  // ================= SIMULATION CONTROLS =================
  router.post(
    '/simulation/start',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    async (req: AuthenticatedRequest, res: Response) => {
      const useSimulatedWeather =
        typeof req.body?.useSimulatedWeather === 'boolean' ? req.body.useSimulatedWeather : true;
      const result = await startSimulation(store, req.user!.email, useSimulatedWeather);
      res.json(result);
    }
  );

  router.post(
    '/simulation/pause',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (_req, res: Response) => {
      res.json({ simulation: pauseSimulation(store) });
    }
  );

  router.post(
    '/simulation/resume',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      res.json({ simulation: resumeSimulation(store, req.user!.email) });
    }
  );

  router.post(
    '/simulation/reset',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    (req: AuthenticatedRequest, res: Response) => {
      res.json({ simulation: resetSimulation(store, req.user!.email) });
    }
  );

  router.post(
    '/simulation/run-again',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    async (req: AuthenticatedRequest, res: Response) => {
      const result = await runSimulationAgain(store, req.user!.email);
      res.json(result);
    }
  );

  router.post(
    '/simulation/event',
    requireRole(['admin', 'coordinator', 'dispatcher']),
    async (req: AuthenticatedRequest, res: Response) => {
      const eventType = req.body?.eventType;
      if (
        ![
          'supplier_unavailable',
          'vehicle_unavailable',
          'route_hazard',
          'increased_demand',
          'delivery_delay',
        ].includes(eventType)
      ) {
        res.status(400).json({ error: 'Invalid simulation dynamic event type.' });
        return;
      }
      const result = await triggerDynamicSimulationEvent(store, eventType, req.user!.email);
      res.json(result);
    }
  );

  return router;
}
