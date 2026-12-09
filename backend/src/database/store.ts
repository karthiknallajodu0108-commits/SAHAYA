import crypto from 'node:crypto';
import type {
  AgentMessage,
  AgentName,
  AgentRunRecord,
  AuditLogEntry,
  DeliveryOrder,
  EmergencyMission,
  InventoryTransaction,
  NotificationItem,
  OptimizationResult,
  OrderStatus,
  Organization,
  PriorityLevel,
  ReliefCenter,
  ResourceCategory,
  RoadHazard,
  ShelterRecord,
  SimulationState,
  SosRequest,
  Supplier,
  SupplierInventoryItem,
  SupplyRequest,
  UserProfile,
  UserRole,
  Vehicle,
  VolunteerRecord,
  WeatherObservation,
} from '../types/domain.ts';

export interface StoredUserRecord extends UserProfile {
  passwordHash: string;
  passwordSalt: string;
  resetToken: string | null;
  resetTokenExpiresAt: number | null;
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  const derived = crypto.scryptSync(password, storedSalt, 64);
  const target = Buffer.from(storedHash, 'hex');
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

const DEFAULT_ORG_ID = '11111111-1111-4111-8111-111111111111';
const DEFAULT_MISSION_ID = '22222222-2222-4222-8222-222222222222';

export class ResqGridStore {
  organizations: Organization[] = [];
  users: StoredUserRecord[] = [];
  missions: EmergencyMission[] = [];
  reliefCenters: ReliefCenter[] = [];
  suppliers: Supplier[] = [];
  inventory: SupplierInventoryItem[] = [];
  inventoryTransactions: InventoryTransaction[] = [];
  requests: SupplyRequest[] = [];
  vehicles: Vehicle[] = [];
  orders: DeliveryOrder[] = [];
  roadHazards: RoadHazard[] = [];
  weatherObservations: WeatherObservation[] = [];
  agentRuns: AgentRunRecord[] = [];
  agentMessages: AgentMessage[] = [];
  optimizationResults: OptimizationResult[] = [];
  shelters: ShelterRecord[] = [];
  volunteers: VolunteerRecord[] = [];
  sosRequests: SosRequest[] = [];
  notifications: NotificationItem[] = [];
  auditLogs: AuditLogEntry[] = [];
  simulation: SimulationState = {
    status: 'idle',
    scenarioName: 'Krishna River Basin Monsoon Flood Response — Vijayawada (Simulated)',
    tickCount: 0,
    startedAt: null,
    lastTickAt: null,
    activeEvents: [],
    useSimulatedWeather: false,
  };

  private orderCounter = 1000;
  private reservedOrderInventoryKeys = new Set<string>();

  constructor() {
    this.seedUsersAndOrgs();
    this.resetOperationalScenario();
  }

  private seedUsersAndOrgs(): void {
    const now = new Date().toISOString();
    this.organizations = [
      {
        id: DEFAULT_ORG_ID,
        name: 'Andhra Pradesh Emergency Logistics Command',
        region: 'Vijayawada — Krishna River Basin, Andhra Pradesh, India',
        contactEmail: 'ops@sahaya-demo.local',
        createdAt: now,
      },
    ];

    const demoAdminCreds = hashPassword('Sahaya!2026');
    const demoDispatcherCreds = hashPassword('Dispatch!2026');
    this.users = [
      {
        id: '99999999-9999-4999-8999-999999999901',
        email: 'coordinator@sahaya.local',
        fullName: 'Ananya Rao',
        role: 'admin',
        organizationId: DEFAULT_ORG_ID,
        organizationName: 'Andhra Pradesh Emergency Logistics Command',
        title: 'Lead Emergency Logistics Coordinator',
        createdAt: now,
        passwordHash: demoAdminCreds.hash,
        passwordSalt: demoAdminCreds.salt,
        resetToken: null,
        resetTokenExpiresAt: null,
      },
      {
        id: '99999999-9999-4999-8999-999999999902',
        email: 'dispatcher@sahaya.local',
        fullName: 'Karthik Reddy',
        role: 'dispatcher',
        organizationId: DEFAULT_ORG_ID,
        organizationName: 'Andhra Pradesh Emergency Logistics Command',
        title: 'Regional Fleet & Supply Dispatcher',
        createdAt: now,
        passwordHash: demoDispatcherCreds.hash,
        passwordSalt: demoDispatcherCreds.salt,
        resetToken: null,
        resetTokenExpiresAt: null,
      },
    ];
  }

  public getDefaultOrganizationId(): string {
    return DEFAULT_ORG_ID;
  }

  public getPublicProfile(user: StoredUserRecord): UserProfile {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      organizationId: user.organizationId,
      organizationName: user.organizationName,
      title: user.title,
      createdAt: user.createdAt,
    };
  }

  public resetOperationalScenario(): void {
    const now = new Date();
    const isoNow = now.toISOString();
    const hoursFromNow = (h: number) => new Date(now.getTime() + h * 3600_000).toISOString();

    this.orderCounter = 1000;
    this.reservedOrderInventoryKeys.clear();

    this.missions = [
      {
        id: DEFAULT_MISSION_ID,
        organizationId: DEFAULT_ORG_ID,
        code: 'MSN-FLD-2026-01',
        title: 'Krishna River Basin Monsoon Flood Relief',
        emergencyType: 'Severe Flooding',
        region: 'Vijayawada & Guntur Corridor, Andhra Pradesh',
        status: 'active',
        severity: 'critical',
        startedAt: hoursFromNow(-3),
        updatedAt: isoNow,
        isSimulated: true,
        summary:
          'Coordinating potable water, emergency medical kits, food rations, blankets, and swift-water rescue gear across 3 monsoon flood-impacted relief centers in Vijayawada and Mangalagiri.',
      },
    ];

    // 3 Relief Centers (Vijayawada & Mangalagiri, Andhra Pradesh, India)
    this.reliefCenters = [
      {
        id: '33333333-3333-4333-8333-333333333301',
        organizationId: DEFAULT_ORG_ID,
        code: 'RC-NORTH',
        name: 'Ajit Singh Nagar Flood Relief Center',
        address: 'Ajit Singh Nagar Main Rd, Vijayawada, AP 520015',
        lat: 16.5418,
        lng: 80.6425,
        capacity: 650,
        currentOccupancy: 540,
        contactName: 'Ananya Rao',
        contactPhone: '+91-866-255-0141',
        status: 'critical_need',
        elevationMeters: 17.5,
        dataSource: 'simulated',
      },
      {
        id: '33333333-3333-4333-8333-333333333302',
        organizationId: DEFAULT_ORG_ID,
        code: 'RC-RIVER',
        name: 'Bhavanipuram & Prakasam Barrage Relief Hub',
        address: 'Bhavanipuram Canal Rd, Vijayawada, AP 520012',
        lat: 16.5192,
        lng: 80.5876,
        capacity: 480,
        currentOccupancy: 412,
        contactName: 'Karthik Reddy',
        contactPhone: '+91-866-255-0142',
        status: 'at_capacity',
        elevationMeters: 14.2,
        dataSource: 'simulated',
      },
      {
        id: '33333333-3333-4333-8333-333333333303',
        organizationId: DEFAULT_ORG_ID,
        code: 'RC-SOUTH',
        name: 'Mangalagiri Regional Aid & Shelter Depot',
        address: 'NH-16 Service Rd, Mangalagiri, Guntur, AP 522503',
        lat: 16.4307,
        lng: 80.5681,
        capacity: 520,
        currentOccupancy: 295,
        contactName: 'Priya Sharma',
        contactPhone: '+91-866-255-0143',
        status: 'operational',
        elevationMeters: 42.0,
        dataSource: 'simulated',
      },
    ];

    // 5 Suppliers (Vijayawada, Gannavaram, Ibrahimpatnam & Guntur, India)
    this.suppliers = [
      {
        id: '44444444-4444-4444-8444-444444444401',
        organizationId: DEFAULT_ORG_ID,
        code: 'SUP-AQUA',
        name: 'Krishna Valley Water & Provisions Depot',
        address: 'Autonagar Industrial Estate, Vijayawada, AP 520007',
        lat: 16.4971,
        lng: 80.6845,
        availabilityStatus: 'available',
        maxDailyDispatchUnits: 2400,
        leadTimeMinutes: 18,
        contactName: 'Vikram Naidu',
        contactPhone: '+91-866-255-0201',
        dataSource: 'simulated',
      },
      {
        id: '44444444-4444-4444-8444-444444444402',
        organizationId: DEFAULT_ORG_ID,
        code: 'SUP-MED',
        name: 'Deccan MedCore Clinical Logistics',
        address: 'MG Road, Benz Circle, Vijayawada, AP 520010',
        lat: 16.4998,
        lng: 80.6562,
        availabilityStatus: 'available',
        maxDailyDispatchUnits: 1200,
        leadTimeMinutes: 15,
        contactName: 'Dr. Meera Krishnan',
        contactPhone: '+91-866-255-0202',
        dataSource: 'simulated',
      },
      {
        id: '44444444-4444-4444-8444-444444444403',
        organizationId: DEFAULT_ORG_ID,
        code: 'SUP-NDRF',
        name: 'Andhra State Humanitarian Logistics Warehouse',
        address: 'Gannavaram Logistics Park, NH-16, AP 521101',
        lat: 16.5396,
        lng: 80.7955,
        availabilityStatus: 'available',
        maxDailyDispatchUnits: 3000,
        leadTimeMinutes: 22,
        contactName: 'Suresh Babu',
        contactPhone: '+91-866-255-0203',
        dataSource: 'simulated',
      },
      {
        id: '44444444-4444-4444-8444-444444444404',
        organizationId: DEFAULT_ORG_ID,
        code: 'SUP-RESQ',
        name: 'Godavari Swift-Water & Rescue Equipment Hub',
        address: 'Ibrahimpatnam Staging Yard, Vijayawada, AP 521456',
        lat: 16.5882,
        lng: 80.5284,
        availabilityStatus: 'limited',
        maxDailyDispatchUnits: 950,
        leadTimeMinutes: 25,
        contactName: 'Divya Menon',
        contactPhone: '+91-866-255-0204',
        dataSource: 'simulated',
      },
      {
        id: '44444444-4444-4444-8444-444444444405',
        organizationId: DEFAULT_ORG_ID,
        code: 'SUP-HIGH',
        name: 'Guntur Highland Relief Staging Center',
        address: 'Kaza Toll Logistics Hub, NH-16, Guntur, AP 522503',
        lat: 16.3958,
        lng: 80.5412,
        availabilityStatus: 'available',
        maxDailyDispatchUnits: 2100,
        leadTimeMinutes: 30,
        contactName: 'Ravi Teja',
        contactPhone: '+91-866-255-0205',
        dataSource: 'simulated',
      },
    ];

    // Multi-category inventory across all 5 suppliers
    const invSeed: Array<{
      id: string;
      supplierId: string;
      category: ResourceCategory;
      unit: string;
      total: number;
      threshold: number;
      weightKg: number;
    }> = [
      { id: 'inv-01', supplierId: '44444444-4444-4444-8444-444444444401', category: 'Drinking water', unit: 'cases (24L)', total: 820, threshold: 180, weightKg: 12 },
      { id: 'inv-02', supplierId: '44444444-4444-4444-8444-444444444401', category: 'Food', unit: 'ration packs', total: 540, threshold: 120, weightKg: 4.5 },
      { id: 'inv-03', supplierId: '44444444-4444-4444-8444-444444444401', category: 'Hygiene supplies', unit: 'family kits', total: 290, threshold: 80, weightKg: 3 },
      { id: 'inv-04', supplierId: '44444444-4444-4444-8444-444444444402', category: 'Medical supplies', unit: 'trauma kits', total: 310, threshold: 90, weightKg: 5.2 },
      { id: 'inv-05', supplierId: '44444444-4444-4444-8444-444444444402', category: 'Hygiene supplies', unit: 'sanitation packs', total: 180, threshold: 60, weightKg: 2.5 },
      { id: 'inv-06', supplierId: '44444444-4444-4444-8444-444444444402', category: 'Emergency kits', unit: 'field first-aid kits', total: 140, threshold: 50, weightKg: 4 },
      { id: 'inv-07', supplierId: '44444444-4444-4444-8444-444444444403', category: 'Drinking water', unit: 'cases (24L)', total: 960, threshold: 200, weightKg: 12 },
      { id: 'inv-08', supplierId: '44444444-4444-4444-8444-444444444403', category: 'Food', unit: 'ration packs', total: 780, threshold: 150, weightKg: 4.5 },
      { id: 'inv-09', supplierId: '44444444-4444-4444-8444-444444444403', category: 'Blankets', unit: 'thermal packs', total: 640, threshold: 150, weightKg: 2.2 },
      { id: 'inv-10', supplierId: '44444444-4444-4444-8444-444444444403', category: 'Emergency kits', unit: 'family 72h kits', total: 420, threshold: 100, weightKg: 6.5 },
      { id: 'inv-11', supplierId: '44444444-4444-4444-8444-444444444404', category: 'Rescue equipment', unit: 'swift-water gear sets', total: 95, threshold: 40, weightKg: 14 },
      { id: 'inv-12', supplierId: '44444444-4444-4444-8444-444444444404', category: 'Emergency kits', unit: 'flood lighting & radio kits', total: 165, threshold: 50, weightKg: 7 },
      { id: 'inv-13', supplierId: '44444444-4444-4444-8444-444444444405', category: 'Drinking water', unit: 'cases (24L)', total: 700, threshold: 150, weightKg: 12 },
      { id: 'inv-14', supplierId: '44444444-4444-4444-8444-444444444405', category: 'Medical supplies', unit: 'trauma kits', total: 145, threshold: 60, weightKg: 5.2 },
      { id: 'inv-15', supplierId: '44444444-4444-4444-8444-444444444405', category: 'Blankets', unit: 'thermal packs', total: 510, threshold: 120, weightKg: 2.2 },
      { id: 'inv-16', supplierId: '44444444-4444-4444-8444-444444444405', category: 'Rescue equipment', unit: 'swift-water gear sets', total: 60, threshold: 30, weightKg: 14 },
    ];

    this.inventory = invSeed.map((item) => {
      const sup = this.suppliers.find((s) => s.id === item.supplierId)!;
      return {
        id: item.id,
        supplierId: item.supplierId,
        supplierName: sup.name,
        category: item.category,
        unit: item.unit,
        totalQuantity: item.total,
        reservedQuantity: 0,
        availableQuantity: item.total,
        reorderThreshold: item.threshold,
        unitWeightKg: item.weightKg,
        updatedAt: isoNow,
        dataSource: 'simulated',
      };
    });

    // 6 Vehicles (staged across Vijayawada, Gannavaram, Ibrahimpatnam & Guntur)
    this.vehicles = [
      {
        id: '55555555-5555-4555-8555-555555555501',
        organizationId: DEFAULT_ORG_ID,
        vehicleCode: 'SH-TRK-01',
        name: 'High-Clearance Carrier Alpha',
        vehicleType: 'High-Clearance 4x4 Truck',
        capacityUnits: 600,
        maxPayloadKg: 4800,
        currentLat: 16.4985,
        currentLng: 80.681,
        baseLocation: 'Autonagar Industrial Yard',
        availability: 'available',
        assignedMissionId: null,
        assignedOrderId: null,
        deliveryStatus: 'Standby — Ready',
        fuelPercent: 94,
        isSimulatedPosition: true,
        lastUpdated: isoNow,
      },
      {
        id: '55555555-5555-4555-8555-555555555502',
        organizationId: DEFAULT_ORG_ID,
        vehicleCode: 'SH-MED-02',
        name: 'Cold-Chain Medical Unit Bravo',
        vehicleType: 'Refrigerated Medical Van',
        capacityUnits: 320,
        maxPayloadKg: 2200,
        currentLat: 16.5015,
        currentLng: 80.654,
        baseLocation: 'Benz Circle Medical Hub',
        availability: 'available',
        assignedMissionId: null,
        assignedOrderId: null,
        deliveryStatus: 'Standby — Ready',
        fuelPercent: 88,
        isSimulatedPosition: true,
        lastUpdated: isoNow,
      },
      {
        id: '55555555-5555-4555-8555-555555555503',
        organizationId: DEFAULT_ORG_ID,
        vehicleCode: 'SH-HVY-03',
        name: 'Heavy Relief Cargo Charlie',
        vehicleType: 'Heavy Cargo Carrier',
        capacityUnits: 1100,
        maxPayloadKg: 9500,
        currentLat: 16.537,
        currentLng: 80.788,
        baseLocation: 'Gannavaram NH-16 Warehouse',
        availability: 'available',
        assignedMissionId: null,
        assignedOrderId: null,
        deliveryStatus: 'Standby — Ready',
        fuelPercent: 91,
        isSimulatedPosition: true,
        lastUpdated: isoNow,
      },
      {
        id: '55555555-5555-4555-8555-555555555504',
        organizationId: DEFAULT_ORG_ID,
        vehicleCode: 'SH-AMP-04',
        name: 'Amphibious Flood Unit Delta',
        vehicleType: 'Amphibious Rescue Truck',
        capacityUnits: 420,
        maxPayloadKg: 3500,
        currentLat: 16.584,
        currentLng: 80.533,
        baseLocation: 'Ibrahimpatnam Flood Base',
        availability: 'available',
        assignedMissionId: null,
        assignedOrderId: null,
        deliveryStatus: 'Standby — Ready',
        fuelPercent: 86,
        isSimulatedPosition: true,
        lastUpdated: isoNow,
      },
      {
        id: '55555555-5555-4555-8555-555555555505',
        organizationId: DEFAULT_ORG_ID,
        vehicleCode: 'SH-VAN-05',
        name: 'Rapid Aid Utility Echo',
        vehicleType: 'Utility Relief Van',
        capacityUnits: 480,
        maxPayloadKg: 2900,
        currentLat: 16.401,
        currentLng: 80.546,
        baseLocation: 'Kaza NH-16 Staging Post',
        availability: 'available',
        assignedMissionId: null,
        assignedOrderId: null,
        deliveryStatus: 'Standby — Ready',
        fuelPercent: 97,
        isSimulatedPosition: true,
        lastUpdated: isoNow,
      },
      {
        id: '55555555-5555-4555-8555-555555555506',
        organizationId: DEFAULT_ORG_ID,
        vehicleCode: 'SH-SUV-06',
        name: 'Scout & Triage Unit Foxtrot',
        vehicleType: 'Rapid Response SUV',
        capacityUnits: 180,
        maxPayloadKg: 1100,
        currentLat: 16.5165,
        currentLng: 80.631,
        baseLocation: 'Eluru Road Command Post',
        availability: 'available',
        assignedMissionId: null,
        assignedOrderId: null,
        deliveryStatus: 'Standby — Ready',
        fuelPercent: 82,
        isSimulatedPosition: true,
        lastUpdated: isoNow,
      },
    ];

    // Known Road Hazards (Vijayawada / Budameru / Prakasam Barrage)
    this.roadHazards = [
      {
        id: '66666666-6666-4666-8666-666666666601',
        organizationId: DEFAULT_ORG_ID,
        title: 'Budameru Rivulet Low-Water Crossing',
        hazardType: 'flooded_road',
        severity: 'high',
        lat: 16.5352,
        lng: 80.6512,
        radiusMeters: 650,
        description:
          'Operator-logged standing floodwater along the Budameru canal bund road. Treat as impassable until APSDMA engineers verify road safety.',
        reportedBy: 'APSDMA Flood Control Cell',
        active: true,
        reportedAt: hoursFromNow(-1.5),
        dataSource: 'simulated',
      },
      {
        id: '66666666-6666-4666-8666-666666666602',
        organizationId: DEFAULT_ORG_ID,
        title: 'Prakasam Barrage Approach Waterlogging',
        hazardType: 'debris',
        severity: 'medium',
        lat: 16.5068,
        lng: 80.6048,
        radiusMeters: 400,
        description:
          'Surface waterlogging and fallen branches restricting eastbound barrage approach lane; manual delay advisory entered.',
        reportedBy: 'Field Scout Unit 06',
        active: true,
        reportedAt: hoursFromNow(-0.8),
        dataSource: 'simulated',
      },
    ];

    // Initial Emergency Relief Requests across multiple categories & priorities
    this.requests = [
      {
        id: 'req-001',
        organizationId: DEFAULT_ORG_ID,
        missionId: DEFAULT_MISSION_ID,
        title: 'Potable Water Resupply — Ajit Singh Nagar Relief Hub',
        emergencyType: 'Severe Flooding',
        reliefCenterId: '33333333-3333-4333-8333-333333333301',
        reliefCenterName: 'Ajit Singh Nagar Flood Relief Center',
        location: 'Ajit Singh Nagar Main Rd, Vijayawada, AP 520015',
        lat: 16.5418,
        lng: 80.6425,
        priority: 'critical',
        category: 'Drinking water',
        requiredQuantity: 360,
        allocatedQuantity: 0,
        unit: 'cases (24L)',
        deadline: hoursFromNow(3),
        instructions: 'Deliver to elevated north gate bay; avoid Budameru rivulet low-water crossing.',
        status: 'pending',
        createdAt: hoursFromNow(-1),
        updatedAt: isoNow,
        dataSource: 'simulated',
      },
      {
        id: 'req-002',
        organizationId: DEFAULT_ORG_ID,
        missionId: DEFAULT_MISSION_ID,
        title: 'Emergency Trauma & Cold-Chain Medical Replenishment',
        emergencyType: 'Severe Flooding',
        reliefCenterId: '33333333-3333-4333-8333-333333333302',
        reliefCenterName: 'Bhavanipuram & Prakasam Barrage Relief Hub',
        location: 'Bhavanipuram Canal Rd, Vijayawada, AP 520012',
        lat: 16.5192,
        lng: 80.5876,
        priority: 'critical',
        category: 'Medical supplies',
        requiredQuantity: 150,
        allocatedQuantity: 0,
        unit: 'trauma kits',
        deadline: hoursFromNow(2.5),
        instructions: 'Requires temperature-controlled transport; hand off to relief hub medical officer.',
        status: 'pending',
        createdAt: hoursFromNow(-0.9),
        updatedAt: isoNow,
        dataSource: 'simulated',
      },
      {
        id: 'req-003',
        organizationId: DEFAULT_ORG_ID,
        missionId: DEFAULT_MISSION_ID,
        title: 'Swift-Water Rescue Equipment & Life Jackets',
        emergencyType: 'Severe Flooding',
        reliefCenterId: '33333333-3333-4333-8333-333333333302',
        reliefCenterName: 'Bhavanipuram & Prakasam Barrage Relief Hub',
        location: 'Bhavanipuram Canal Rd, Vijayawada, AP 520012',
        lat: 16.5192,
        lng: 80.5876,
        priority: 'high',
        category: 'Rescue equipment',
        requiredQuantity: 70,
        allocatedQuantity: 0,
        unit: 'swift-water gear sets',
        deadline: hoursFromNow(4),
        instructions: 'Stage near Krishna riverfront rescue boat launch Zone B.',
        status: 'pending',
        createdAt: hoursFromNow(-0.7),
        updatedAt: isoNow,
        dataSource: 'simulated',
      },
      {
        id: 'req-004',
        organizationId: DEFAULT_ORG_ID,
        missionId: DEFAULT_MISSION_ID,
        title: 'Thermal Blankets & Family Food Rations Staging',
        emergencyType: 'Severe Flooding',
        reliefCenterId: '33333333-3333-4333-8333-333333333303',
        reliefCenterName: 'Mangalagiri Regional Aid & Shelter Depot',
        location: 'NH-16 Service Rd, Mangalagiri, Guntur, AP 522503',
        lat: 16.4307,
        lng: 80.5681,
        priority: 'medium',
        category: 'Food',
        requiredQuantity: 420,
        allocatedQuantity: 0,
        unit: 'ration packs',
        deadline: hoursFromNow(6),
        instructions: 'Palletized delivery preferred; forklift available at NH-16 service gate.',
        status: 'pending',
        createdAt: hoursFromNow(-0.5),
        updatedAt: isoNow,
        dataSource: 'simulated',
      },
    ];

    this.orders = [];
    this.inventoryTransactions = [];
    this.agentRuns = [];
    this.agentMessages = [];
    this.optimizationResults = [];

    this.shelters = [
      {
        id: 'shl-01',
        reliefCenterId: '33333333-3333-4333-8333-333333333301',
        name: 'Ajit Singh Nagar ZP High School Relief Camp',
        zone: 'Budameru Basin Zone A',
        capacity: 400,
        occupants: 342,
        medicalStaffOnSite: 6,
        powerStatus: 'generator',
        waterStatus: 'critical',
        updatedAt: isoNow,
        dataSource: 'simulated',
      },
      {
        id: 'shl-02',
        reliefCenterId: '33333333-3333-4333-8333-333333333302',
        name: 'Bhavanipuram Municipal Community Hall',
        zone: 'Prakasam Barrage Corridor Zone B',
        capacity: 320,
        occupants: 298,
        medicalStaffOnSite: 4,
        powerStatus: 'low_fuel',
        waterStatus: 'low',
        updatedAt: isoNow,
        dataSource: 'simulated',
      },
      {
        id: 'shl-03',
        reliefCenterId: '33333333-3333-4333-8333-333333333303',
        name: 'Mangalagiri Indoor Stadium Relief Shelter',
        zone: 'Guntur High-Ground Zone C',
        capacity: 500,
        occupants: 215,
        medicalStaffOnSite: 8,
        powerStatus: 'grid',
        waterStatus: 'adequate',
        updatedAt: isoNow,
        dataSource: 'simulated',
      },
    ];

    this.volunteers = [
      {
        id: 'vol-01',
        fullName: 'Dr. Kavitha Subramanian',
        specialty: 'Medical',
        assignedCenterId: '33333333-3333-4333-8333-333333333302',
        assignedCenterName: 'Bhavanipuram & Prakasam Barrage Relief Hub',
        status: 'active',
        phone: '+91-866-255-0311',
      },
      {
        id: 'vol-02',
        fullName: 'Arjun Verma',
        specialty: 'Swift-Water Rescue',
        assignedCenterId: '33333333-3333-4333-8333-333333333301',
        assignedCenterName: 'Ajit Singh Nagar Flood Relief Center',
        status: 'active',
        phone: '+91-866-255-0312',
      },
      {
        id: 'vol-03',
        fullName: 'Sneha Kulkarni',
        specialty: 'Logistics',
        assignedCenterId: '33333333-3333-4333-8333-333333333303',
        assignedCenterName: 'Mangalagiri Regional Aid & Shelter Depot',
        status: 'active',
        phone: '+91-866-255-0313',
      },
      {
        id: 'vol-04',
        fullName: 'Rohan Deshmukh',
        specialty: 'Communications',
        assignedCenterId: '33333333-3333-4333-8333-333333333301',
        assignedCenterName: 'Ajit Singh Nagar Flood Relief Center',
        status: 'standby',
        phone: '+91-866-255-0314',
      },
    ];

    this.sosRequests = [
      {
        id: 'sos-01',
        callerName: 'Ward Volunteer R. Srinivas',
        locationText: 'Payakapuram Main Canal Road, Vijayawada',
        lat: 16.5492,
        lng: 80.6488,
        peopleAffected: 18,
        urgency: 'critical',
        description: 'Senior care home lost municipal drinking water supply; requesting potable water & medical check.',
        status: 'open',
        createdAt: hoursFromNow(-0.4),
        dataSource: 'simulated',
      },
      {
        id: 'sos-02',
        callerName: 'Krishna Riverfront Watch',
        locationText: 'Undavalli Flood Bank Road, Amaravati Approach',
        lat: 16.4975,
        lng: 80.5835,
        peopleAffected: 7,
        urgency: 'high',
        description: 'Stranded commuters on elevated river bund awaiting swift-water extraction team.',
        status: 'triaged',
        createdAt: hoursFromNow(-0.6),
        dataSource: 'simulated',
      },
    ];

    this.notifications = [
      {
        id: 'notif-01',
        organizationId: DEFAULT_ORG_ID,
        title: 'Krishna Basin Flood Scenario Initialized (Simulated)',
        message:
          '3 relief centers, 5 Andhra Pradesh suppliers, 6 fleet vehicles, and 4 priority relief requests are staged across Vijayawada & Mangalagiri. Run the Master Orchestrator or Start Simulation to coordinate dispatch.',
        severity: 'info',
        category: 'simulation',
        read: false,
        createdAt: isoNow,
        dataSource: 'simulated',
      },
      {
        id: 'notif-02',
        organizationId: DEFAULT_ORG_ID,
        title: 'Low-Stock Watch: Rescue Equipment',
        message:
          'Godavari Swift-Water & Rescue Equipment Hub is operating at limited availability with 95 swift-water gear sets available.',
        severity: 'warning',
        category: 'inventory',
        read: false,
        createdAt: isoNow,
        dataSource: 'simulated',
      },
    ];

    this.auditLogs = [
      {
        id: crypto.randomUUID(),
        organizationId: DEFAULT_ORG_ID,
        actorEmail: 'system@sahaya.local',
        actorRole: 'system',
        action: 'SCENARIO_INITIALIZED',
        entityType: 'emergency_mission',
        entityId: DEFAULT_MISSION_ID,
        details: {
          reliefCenters: this.reliefCenters.length,
          suppliers: this.suppliers.length,
          vehicles: this.vehicles.length,
          requests: this.requests.length,
        },
        createdAt: isoNow,
      },
    ];

    this.simulation = {
      status: 'idle',
      scenarioName: 'Krishna River Basin Monsoon Flood Response — Vijayawada (Simulated)',
      tickCount: 0,
      startedAt: null,
      lastTickAt: null,
      activeEvents: [],
      useSimulatedWeather: false,
    };
  }

  public nextOrderCode(): string {
    this.orderCounter += 1;
    return `ORD-${this.orderCounter}`;
  }

  /**
   * Deterministic atomic inventory reservation with strict validation:
   * - Rejects quantity <= 0
   * - Rejects duplicate reservation for the same (orderId, inventoryId)
   * - Rejects over-reservation / negative stock
   */
  public reserveInventoryAtomically(params: {
    inventoryId: string;
    orderId: string;
    quantity: number;
    actor: string;
    reason: string;
  }): InventoryTransaction {
    if (!Number.isInteger(params.quantity) || params.quantity <= 0) {
      throw new Error('Reservation quantity must be a positive integer.');
    }

    const item = this.inventory.find((i) => i.id === params.inventoryId);
    if (!item) {
      throw new Error(`Inventory item ${params.inventoryId} not found.`);
    }

    const supplier = this.suppliers.find((s) => s.id === item.supplierId);
    if (!supplier || supplier.availabilityStatus === 'unavailable') {
      throw new Error(`Supplier ${item.supplierName} is currently unavailable.`);
    }

    const dedupeKey = `${params.orderId}:${params.inventoryId}`;
    if (this.reservedOrderInventoryKeys.has(dedupeKey)) {
      throw new Error(`Duplicate inventory reservation blocked for order ${params.orderId}.`);
    }

    const previousAvailable = item.totalQuantity - item.reservedQuantity;
    if (previousAvailable < params.quantity) {
      throw new Error(
        `Insufficient stock at ${item.supplierName} for ${item.category}: requested ${params.quantity}, available ${previousAvailable}.`
      );
    }

    item.reservedQuantity += params.quantity;
    item.availableQuantity = item.totalQuantity - item.reservedQuantity;
    if (item.availableQuantity < 0) {
      // Defensive rollback invariant
      item.reservedQuantity -= params.quantity;
      item.availableQuantity = item.totalQuantity - item.reservedQuantity;
      throw new Error('Negative inventory invariant violation prevented.');
    }
    item.updatedAt = new Date().toISOString();
    this.reservedOrderInventoryKeys.add(dedupeKey);

    const tx: InventoryTransaction = {
      id: crypto.randomUUID(),
      inventoryId: item.id,
      supplierId: item.supplierId,
      orderId: params.orderId,
      type: 'reserve',
      quantity: params.quantity,
      previousAvailable,
      newAvailable: item.availableQuantity,
      actor: params.actor,
      reason: params.reason,
      createdAt: new Date().toISOString(),
    };
    this.inventoryTransactions.unshift(tx);
    return tx;
  }

  public releaseInventoryAtomically(params: {
    supplierId: string;
    category: ResourceCategory;
    orderId: string;
    quantity: number;
    actor: string;
    reason: string;
  }): void {
    const item = this.inventory.find(
      (i) => i.supplierId === params.supplierId && i.category === params.category
    );
    if (!item) return;

    const releaseQty = Math.min(params.quantity, item.reservedQuantity);
    if (releaseQty <= 0) return;

    const previousAvailable = item.availableQuantity;
    item.reservedQuantity -= releaseQty;
    item.availableQuantity = item.totalQuantity - item.reservedQuantity;
    item.updatedAt = new Date().toISOString();
    this.reservedOrderInventoryKeys.delete(`${params.orderId}:${item.id}`);

    this.inventoryTransactions.unshift({
      id: crypto.randomUUID(),
      inventoryId: item.id,
      supplierId: item.supplierId,
      orderId: params.orderId,
      type: 'release',
      quantity: releaseQty,
      previousAvailable,
      newAvailable: item.availableQuantity,
      actor: params.actor,
      reason: params.reason,
      createdAt: new Date().toISOString(),
    });
  }

  /**
   * Safe vehicle assignment preventing duplicate allocations or capacity violations.
   */
  public assignVehicleSafely(params: {
    vehicleId: string;
    orderId: string;
    missionId: string;
    requiredUnits: number;
    requiredWeightKg: number;
  }): Vehicle {
    const vehicle = this.vehicles.find((v) => v.id === params.vehicleId);
    if (!vehicle) {
      throw new Error(`Vehicle ${params.vehicleId} not found.`);
    }
    if (vehicle.availability !== 'available') {
      throw new Error(
        `Vehicle ${vehicle.vehicleCode} cannot be double-assigned (status: ${vehicle.availability}).`
      );
    }
    if (vehicle.assignedOrderId && vehicle.assignedOrderId !== params.orderId) {
      throw new Error(
        `Vehicle ${vehicle.vehicleCode} already has active order ${vehicle.assignedOrderId}.`
      );
    }
    if (vehicle.capacityUnits < params.requiredUnits) {
      throw new Error(
        `Vehicle ${vehicle.vehicleCode} capacity (${vehicle.capacityUnits} units) is insufficient for ${params.requiredUnits} units.`
      );
    }
    if (vehicle.maxPayloadKg < params.requiredWeightKg) {
      throw new Error(
        `Vehicle ${vehicle.vehicleCode} payload limit (${vehicle.maxPayloadKg} kg) exceeded (${Math.round(params.requiredWeightKg)} kg).`
      );
    }

    vehicle.availability = 'assigned';
    vehicle.assignedMissionId = params.missionId;
    vehicle.assignedOrderId = params.orderId;
    vehicle.deliveryStatus = 'Vehicle Assigned';
    vehicle.lastUpdated = new Date().toISOString();
    return vehicle;
  }

  public releaseVehicle(vehicleId: string, statusLabel = 'Standby — Ready'): void {
    const vehicle = this.vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) return;
    if (vehicle.availability !== 'unavailable' && vehicle.availability !== 'maintenance') {
      vehicle.availability = 'available';
    }
    vehicle.assignedOrderId = null;
    vehicle.assignedMissionId = null;
    vehicle.deliveryStatus = statusLabel;
    vehicle.lastUpdated = new Date().toISOString();
  }

  public addNotification(
    title: string,
    message: string,
    severity: NotificationItem['severity'],
    category: NotificationItem['category'],
    dataSource: NotificationItem['dataSource'] = 'simulated'
  ): NotificationItem {
    const item: NotificationItem = {
      id: crypto.randomUUID(),
      organizationId: DEFAULT_ORG_ID,
      title,
      message,
      severity,
      category,
      read: false,
      createdAt: new Date().toISOString(),
      dataSource,
    };
    this.notifications.unshift(item);
    if (this.notifications.length > 100) {
      this.notifications.length = 100;
    }
    return item;
  }

  public addAuditLog(
    actorEmail: string,
    actorRole: UserRole | 'system',
    action: string,
    entityType: string,
    entityId: string,
    details: Record<string, unknown> = {}
  ): void {
    this.auditLogs.unshift({
      id: crypto.randomUUID(),
      organizationId: DEFAULT_ORG_ID,
      actorEmail,
      actorRole,
      action,
      entityType,
      entityId,
      details,
      createdAt: new Date().toISOString(),
    });
    if (this.auditLogs.length > 250) {
      this.auditLogs.length = 250;
    }
  }

  public recordAgentRun(run: AgentRunRecord): void {
    this.agentRuns.unshift(run);
    if (this.agentRuns.length > 120) {
      this.agentRuns.length = 120;
    }
  }

  public recordAgentMessage(msg: Omit<AgentMessage, 'id' | 'timestamp'>): AgentMessage {
    const full: AgentMessage = {
      ...msg,
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
    };
    this.agentMessages.unshift(full);
    if (this.agentMessages.length > 200) {
      this.agentMessages.length = 200;
    }
    return full;
  }

  public getLatestAgentStatuses(): Record<AgentName, AgentRunRecord | null> {
    const names: AgentName[] = [
      'Master Orchestrator',
      'Weather Intelligence Agent',
      'Supply Intelligence Agent',
      'Fleet Management Agent',
      'Route Intelligence Agent',
      'Optimization Agent',
      'Delivery Operations Agent',
    ];
    const map = {} as Record<AgentName, AgentRunRecord | null>;
    for (const name of names) {
      map[name] = this.agentRuns.find((r) => r.agentName === name) ?? null;
    }
    return map;
  }

  public getAnalyticsSummary() {
    const totalRequestedUnits = this.requests
      .filter((r) => r.status !== 'cancelled')
      .reduce((acc, r) => acc + r.requiredQuantity, 0);
    const totalAllocatedUnits = this.requests
      .filter((r) => r.status !== 'cancelled')
      .reduce((acc, r) => acc + r.allocatedQuantity, 0);

    const activeOrders = this.orders.filter(
      (o) =>
        o.status !== 'Delivered — Simulated' &&
        o.status !== 'Cancelled' &&
        o.status !== 'Failed'
    );
    const completedOrders = this.orders.filter((o) => o.status === 'Delivered — Simulated');
    const delayedOrders = this.orders.filter((o) => o.status === 'Delayed');

    const shortages = this.inventory.filter((i) => i.availableQuantity <= i.reorderThreshold);

    const byCategoryMap = new Map<
      ResourceCategory,
      { category: ResourceCategory; available: number; reserved: number; requested: number }
    >();
    for (const item of this.inventory) {
      const existing = byCategoryMap.get(item.category) || {
        category: item.category,
        available: 0,
        reserved: 0,
        requested: 0,
      };
      existing.available += item.availableQuantity;
      existing.reserved += item.reservedQuantity;
      byCategoryMap.set(item.category, existing);
    }
    for (const req of this.requests) {
      if (req.status === 'cancelled') continue;
      const existing = byCategoryMap.get(req.category) || {
        category: req.category,
        available: 0,
        reserved: 0,
        requested: 0,
      };
      existing.requested += req.requiredQuantity;
      byCategoryMap.set(req.category, existing);
    }

    const orderStatusCounts = new Map<OrderStatus, number>();
    for (const o of this.orders) {
      orderStatusCounts.set(o.status, (orderStatusCounts.get(o.status) || 0) + 1);
    }

    return {
      activeMissions: this.missions.filter((m) => m.status === 'active').length,
      pendingRequests: this.requests.filter((r) => r.status === 'pending' || r.status === 'planning' || r.status === 'delayed').length,
      totalRequests: this.requests.filter((r) => r.status !== 'cancelled').length,
      availableSuppliers: this.suppliers.filter((s) => s.availabilityStatus !== 'unavailable').length,
      totalSuppliers: this.suppliers.length,
      availableVehicles: this.vehicles.filter((v) => v.availability === 'available').length,
      totalVehicles: this.vehicles.length,
      resourcesRequested: totalRequestedUnits,
      resourcesAllocated: totalAllocatedUnits,
      fulfillmentRatePct:
        totalRequestedUnits > 0 ? Math.round((totalAllocatedUnits / totalRequestedUnits) * 100) : 0,
      deliveriesInProgress: activeOrders.length,
      deliveriesCompleted: completedOrders.length,
      deliveriesDelayed: delayedOrders.length,
      activeHazards: this.roadHazards.filter((h) => h.active).length,
      shortageAlerts: shortages.map((s) => ({
        inventoryId: s.id,
        supplierName: s.supplierName,
        category: s.category,
        availableQuantity: s.availableQuantity,
        reorderThreshold: s.reorderThreshold,
        unit: s.unit,
      })),
      inventoryByCategory: Array.from(byCategoryMap.values()),
      orderStatusBreakdown: Array.from(orderStatusCounts.entries()).map(([status, count]) => ({
        status,
        count,
      })),
      fleetUtilization: [
        { status: 'Available', count: this.vehicles.filter((v) => v.availability === 'available').length },
        { status: 'Assigned / Transit', count: this.vehicles.filter((v) => v.availability === 'assigned' || v.availability === 'in_transit').length },
        { status: 'Unavailable / Maint', count: this.vehicles.filter((v) => v.availability === 'unavailable' || v.availability === 'maintenance').length },
      ],
    };
  }
}

export const store = new ResqGridStore();
