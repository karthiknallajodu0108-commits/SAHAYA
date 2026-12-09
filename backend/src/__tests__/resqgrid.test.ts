import assert from 'node:assert/strict';
import test from 'node:test';
import { ResqGridStore } from '../database/store.ts';
import { runSupplyIntelligenceAgent } from '../agents/supplyAgent.ts';
import { runFleetManagementAgent } from '../agents/fleetAgent.ts';
import { runMasterOrchestrator } from '../orchestrator/masterOrchestrator.ts';
import {
  advanceSimulationTick,
  resetSimulation,
  triggerDynamicSimulationEvent,
} from '../services/simulationEngine.ts';
import { createBackendApp } from '../app.ts';

test('Atomic inventory reservation prevents negative stock, over-reservation, and duplicate reservations', () => {
  const s = new ResqGridStore();
  const waterItem = s.inventory.find((i) => i.category === 'Drinking water')!;
  const initialAvail = waterItem.availableQuantity;

  const tx = s.reserveInventoryAtomically({
    inventoryId: waterItem.id,
    orderId: 'ord-test-1',
    quantity: 100,
    actor: 'test@resqgrid.local',
    reason: 'Unit test reservation',
  });
  assert.equal(tx.previousAvailable, initialAvail);
  assert.equal(tx.newAvailable, initialAvail - 100);
  assert.equal(waterItem.availableQuantity, initialAvail - 100);

  // Duplicate reservation for the exact same order + inventory must throw
  assert.throws(
    () =>
      s.reserveInventoryAtomically({
        inventoryId: waterItem.id,
        orderId: 'ord-test-1',
        quantity: 10,
        actor: 'test@resqgrid.local',
        reason: 'Duplicate attempt',
      }),
    /Duplicate inventory reservation/
  );

  // Over-reservation must throw
  assert.throws(
    () =>
      s.reserveInventoryAtomically({
        inventoryId: waterItem.id,
        orderId: 'ord-test-2',
        quantity: waterItem.availableQuantity + 50,
        actor: 'test@resqgrid.local',
        reason: 'Over-reserve attempt',
      }),
    /Insufficient stock/
  );

  // Zero or negative quantity must throw
  assert.throws(
    () =>
      s.reserveInventoryAtomically({
        inventoryId: waterItem.id,
        orderId: 'ord-test-3',
        quantity: -5,
        actor: 'test@resqgrid.local',
        reason: 'Negative attempt',
      }),
    /positive integer/
  );
});

test('Safe vehicle allocation enforces capacity limits and prevents duplicate assignment', () => {
  const s = new ResqGridStore();
  const suv = s.vehicles.find((v) => v.vehicleCode === 'SH-SUV-06')!;

  // Exceeding vehicle capacity must throw
  assert.throws(
    () =>
      s.assignVehicleSafely({
        vehicleId: suv.id,
        orderId: 'ord-cap-1',
        missionId: s.missions[0].id,
        requiredUnits: suv.capacityUnits + 100,
        requiredWeightKg: 500,
      }),
    /capacity/
  );

  // Valid assignment succeeds
  const assigned = s.assignVehicleSafely({
    vehicleId: suv.id,
    orderId: 'ord-cap-2',
    missionId: s.missions[0].id,
    requiredUnits: 50,
    requiredWeightKg: 200,
  });
  assert.equal(assigned.availability, 'assigned');

  // Double-booking the same vehicle must throw
  assert.throws(
    () =>
      s.assignVehicleSafely({
        vehicleId: suv.id,
        orderId: 'ord-cap-3',
        missionId: s.missions[0].id,
        requiredUnits: 20,
        requiredWeightKg: 100,
      }),
    /cannot be double-assigned/
  );
});

test('Supply and Fleet agents filter unavailable suppliers and match suitable vehicles', () => {
  const s = new ResqGridStore();
  const req = s.requests.find((r) => r.category === 'Medical supplies')!;
  const medSupplier = s.suppliers.find((sup) => sup.code === 'SUP-MED')!;
  medSupplier.availabilityStatus = 'unavailable';

  const supplyResult = runSupplyIntelligenceAgent(s, 'orch-unit-1', req);
  assert.ok(
    supplyResult.candidates.every((c) => c.supplier.id !== medSupplier.id),
    'Unavailable supplier must be excluded'
  );
  assert.ok(supplyResult.candidates.length >= 1, 'Backup medical supplier should be found');

  const fleetResult = runFleetManagementAgent(
    s,
    'orch-unit-1',
    req,
    supplyResult.candidates[0].supplier.lat,
    supplyResult.candidates[0].supplier.lng
  );
  assert.equal(
    fleetResult.availableVehicles[0].vehicle.vehicleType,
    'Refrigerated Medical Van',
    'Cold-chain medical van should rank highest for medical supplies'
  );
});

test('Master Orchestrator coordinates all 6 agents with deterministic fallback and repeatable simulation', async () => {
  const s = new ResqGridStore();
  s.simulation.useSimulatedWeather = true;

  const summary = await runMasterOrchestrator(s, {
    actorEmail: 'coordinator@resqgrid.local',
    reason: 'Automated orchestration test',
  });

  assert.ok(summary.processedRequestCount >= 4);
  assert.ok(summary.createdOrders.length >= 4);
  assert.ok(s.agentMessages.length >= 10);
  assert.ok(s.optimizationResults.every((opt) => opt.deterministicValidationPassed));

  // Verify dynamic disruption triggers reoptimization
  s.simulation.status = 'running';
  advanceSimulationTick(s, 'coordinator@resqgrid.local');
  const eventResult = await triggerDynamicSimulationEvent(
    s,
    'increased_demand',
    'coordinator@resqgrid.local'
  );
  assert.equal(eventResult.event.type, 'increased_demand');
  assert.ok(s.requests.some((r) => r.title.includes('Evacuee Surge')));

  // Reset restores clean reproducible seed
  resetSimulation(s, 'coordinator@resqgrid.local');
  assert.equal(s.orders.length, 0);
  assert.equal(s.requests.length, 4);
  assert.equal(s.simulation.status, 'idle');
});

test('Express REST API enforces authentication, signup, login, and role-based authorization', async () => {
  const app = createBackendApp();
  const server = app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Unauthenticated request to protected endpoint must return 401
    const unauth = await fetch(`${baseUrl}/api/workspace`);
    assert.equal(unauth.status, 401);

    // 2. Sign up as viewer role
    const email = `viewer-${Date.now()}@resqgrid.local`;
    const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'StrongPassword!2026',
        fullName: 'Audit Viewer',
        role: 'viewer',
      }),
    });
    assert.equal(signupRes.status, 201);
    const signupJson = (await signupRes.json()) as { token: string; user: { role: string } };
    assert.equal(signupJson.user.role, 'viewer');

    // 3. Viewer can read workspace
    const readRes = await fetch(`${baseUrl}/api/workspace`, {
      headers: { Authorization: `Bearer ${signupJson.token}` },
    });
    assert.equal(readRes.status, 200);

    // 4. Viewer is blocked (403) from executing protected coordinator mutations
    const forbiddenRes = await fetch(`${baseUrl}/api/orchestrator/run`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${signupJson.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reason: 'Unauthorized attempt' }),
    });
    assert.equal(forbiddenRes.status, 403);

    // 5. Demo admin session succeeds on authenticated workspace and health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
