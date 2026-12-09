export type DataProvenance = 'live_api' | 'database' | 'simulated' | 'ai_recommendation';
export type UserRole = 'admin' | 'coordinator' | 'dispatcher' | 'viewer';
export type PriorityLevel = 'critical' | 'high' | 'medium' | 'low';

export type ResourceCategory =
  | 'Drinking water'
  | 'Food'
  | 'Medical supplies'
  | 'Emergency kits'
  | 'Blankets'
  | 'Hygiene supplies'
  | 'Rescue equipment';

export const RESOURCE_CATEGORIES: ResourceCategory[] = [
  'Drinking water',
  'Food',
  'Medical supplies',
  'Emergency kits',
  'Blankets',
  'Hygiene supplies',
  'Rescue equipment',
];

export type RequestStatus =
  | 'pending'
  | 'planning'
  | 'allocated'
  | 'in_transit'
  | 'fulfilled'
  | 'delayed'
  | 'cancelled';

export type OrderStatus =
  | 'Pending'
  | 'Planning'
  | 'Stock Reserved'
  | 'Vehicle Assigned'
  | 'Dispatched — Simulated'
  | 'In Transit — Simulated'
  | 'Delivered — Simulated'
  | 'Delayed'
  | 'Failed'
  | 'Cancelled';

export type AgentName =
  | 'Master Orchestrator'
  | 'Weather Intelligence Agent'
  | 'Supply Intelligence Agent'
  | 'Fleet Management Agent'
  | 'Route Intelligence Agent'
  | 'Optimization Agent'
  | 'Delivery Operations Agent';

export type AgentStatus = 'Idle' | 'Running' | 'Completed' | 'Failed' | 'Waiting';

export type VehicleType =
  | 'High-Clearance 4x4 Truck'
  | 'Refrigerated Medical Van'
  | 'Heavy Cargo Carrier'
  | 'Utility Relief Van'
  | 'Amphibious Rescue Truck'
  | 'Rapid Response SUV';

export interface Organization {
  id: string;
  name: string;
  region: string;
  contactEmail: string;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  organizationId: string;
  organizationName: string;
  title: string;
  createdAt: string;
}

export interface EmergencyMission {
  id: string;
  organizationId: string;
  code: string;
  title: string;
  emergencyType: string;
  region: string;
  status: 'active' | 'monitoring' | 'paused' | 'completed';
  severity: PriorityLevel;
  startedAt: string;
  updatedAt: string;
  isSimulated: boolean;
  summary: string;
}

export interface ReliefCenter {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  address: string;
  lat: number;
  lng: number;
  capacity: number;
  currentOccupancy: number;
  contactName: string;
  contactPhone: string;
  status: 'operational' | 'at_capacity' | 'critical_need' | 'standby';
  elevationMeters: number;
  dataSource: DataProvenance;
}

export interface Supplier {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  address: string;
  lat: number;
  lng: number;
  availabilityStatus: 'available' | 'limited' | 'unavailable';
  maxDailyDispatchUnits: number;
  leadTimeMinutes: number;
  contactName: string;
  contactPhone: string;
  dataSource: DataProvenance;
}

export interface SupplierInventoryItem {
  id: string;
  supplierId: string;
  supplierName: string;
  category: ResourceCategory;
  unit: string;
  totalQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  reorderThreshold: number;
  unitWeightKg: number;
  updatedAt: string;
  dataSource: DataProvenance;
}

export interface InventoryTransaction {
  id: string;
  inventoryId: string;
  supplierId: string;
  orderId: string | null;
  type: 'reserve' | 'release' | 'restock' | 'consume' | 'adjust';
  quantity: number;
  previousAvailable: number;
  newAvailable: number;
  actor: string;
  reason: string;
  createdAt: string;
}

export interface SupplyRequest {
  id: string;
  organizationId: string;
  missionId: string;
  title: string;
  emergencyType: string;
  reliefCenterId: string;
  reliefCenterName: string;
  location: string;
  lat: number;
  lng: number;
  priority: PriorityLevel;
  category: ResourceCategory;
  requiredQuantity: number;
  allocatedQuantity: number;
  unit: string;
  deadline: string;
  instructions: string;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
  dataSource: DataProvenance;
}

export interface Vehicle {
  id: string;
  organizationId: string;
  vehicleCode: string;
  name: string;
  vehicleType: VehicleType;
  capacityUnits: number;
  maxPayloadKg: number;
  currentLat: number;
  currentLng: number;
  baseLocation: string;
  availability: 'available' | 'assigned' | 'in_transit' | 'maintenance' | 'unavailable';
  assignedMissionId: string | null;
  assignedOrderId: string | null;
  deliveryStatus: string;
  fuelPercent: number;
  isSimulatedPosition: boolean;
  lastUpdated: string;
}

export interface CandidateRoute {
  id: string;
  originLat: number;
  originLng: number;
  destinationLat: number;
  destinationLng: number;
  distanceKm: number;
  durationMinutes: number;
  geometry: [number, number][];
  hazardWarnings: string[];
  routeLabel: string;
  source: 'osrm_live' | 'osrm_fallback_simulated';
  disclaimer: string;
}

export interface RoadHazard {
  id: string;
  organizationId: string;
  title: string;
  hazardType: 'flooded_road' | 'bridge_closure' | 'debris' | 'landslide' | 'power_line';
  severity: 'high' | 'medium' | 'low';
  lat: number;
  lng: number;
  radiusMeters: number;
  description: string;
  reportedBy: string;
  active: boolean;
  reportedAt: string;
  dataSource: DataProvenance;
}

export interface DeliveryOrder {
  id: string;
  orderCode: string;
  organizationId: string;
  missionId: string;
  requestId: string;
  requestTitle: string;
  supplierId: string;
  supplierName: string;
  category: ResourceCategory;
  quantity: number;
  unit: string;
  vehicleId: string;
  vehicleCode: string;
  destinationCenterId: string;
  destinationName: string;
  destinationLat: number;
  destinationLng: number;
  originLat: number;
  originLng: number;
  route: CandidateRoute;
  status: OrderStatus;
  progressPercent: number;
  estimatedArrival: string;
  lastUpdate: string;
  delayReason: string | null;
  isSimulated: boolean;
  optimizationRunId: string;
  trackingEvents: {
    timestamp: string;
    status: OrderStatus;
    note: string;
  }[];
}

export interface WeatherObservation {
  id: string;
  reliefCenterId: string;
  reliefCenterName: string;
  lat: number;
  lng: number;
  temperatureC: number;
  precipitationMm: number;
  rainfallNext24hMm: number;
  windSpeedKmh: number;
  windGustsKmh: number;
  weatherCode: number;
  conditionSummary: string;
  riskLevel: 'high' | 'moderate' | 'low';
  riskNotes: string;
  disclaimer: string;
  hourlyForecast: {
    time: string;
    precipitationMm: number;
    windSpeedKmh: number;
    temperatureC: number;
  }[];
  observedAt: string;
  dataSource: 'open_meteo_live' | 'simulated_weather';
  apiError: string | null;
}

export interface AgentRunRecord {
  id: string;
  orchestrationId: string;
  agentName: AgentName;
  status: AgentStatus;
  currentTask: string;
  startedAt: string;
  completedAt: string | null;
  durationMs: number;
  inputSummary: Record<string, unknown>;
  outputSummary: Record<string, unknown>;
  decisions: string[];
  errors: string[];
  usedGemini: boolean;
  aiFallbackReason: string | null;
  dataSource: DataProvenance;
}

export interface AgentMessage {
  id: string;
  orchestrationId: string;
  fromAgent: AgentName;
  toAgent: AgentName;
  messageType: 'dispatch' | 'data_handoff' | 'validation' | 'warning' | 'reoptimization';
  summary: string;
  payload: Record<string, unknown>;
  timestamp: string;
}

export interface OptimizationResult {
  id: string;
  orchestrationId: string;
  requestId: string;
  createdAt: string;
  selectedSupplierId: string | null;
  selectedVehicleId: string | null;
  allocatedQuantity: number;
  shortageQuantity: number;
  estimatedDistanceKm: number;
  estimatedDurationMin: number;
  aiRecommendationUsed: boolean;
  aiRationale: string;
  deterministicValidationPassed: boolean;
  validationNotes: string[];
  dataSource: DataProvenance;
}

export interface ShelterRecord {
  id: string;
  reliefCenterId: string;
  name: string;
  zone: string;
  capacity: number;
  occupants: number;
  medicalStaffOnSite: number;
  powerStatus: 'grid' | 'generator' | 'low_fuel';
  waterStatus: 'adequate' | 'low' | 'critical';
  updatedAt: string;
  dataSource: DataProvenance;
}

export interface VolunteerRecord {
  id: string;
  fullName: string;
  specialty: 'Medical' | 'Logistics' | 'Swift-Water Rescue' | 'Communications' | 'Shelter Ops';
  assignedCenterId: string | null;
  assignedCenterName: string;
  status: 'active' | 'standby' | 'off_duty';
  phone: string;
}

export interface SosRequest {
  id: string;
  callerName: string;
  locationText: string;
  lat: number;
  lng: number;
  peopleAffected: number;
  urgency: PriorityLevel;
  description: string;
  status: 'open' | 'triaged' | 'linked_to_request' | 'resolved';
  createdAt: string;
  dataSource: DataProvenance;
}

export interface NotificationItem {
  id: string;
  organizationId: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  category: 'orchestrator' | 'inventory' | 'weather' | 'delivery' | 'simulation' | 'security';
  read: boolean;
  createdAt: string;
  dataSource: DataProvenance;
}

export interface AuditLogEntry {
  id: string;
  organizationId: string;
  actorEmail: string;
  actorRole: UserRole | 'system';
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface SimulationState {
  status: 'idle' | 'running' | 'paused' | 'completed';
  scenarioName: string;
  tickCount: number;
  startedAt: string | null;
  lastTickAt: string | null;
  activeEvents: {
    id: string;
    type:
      | 'supplier_unavailable'
      | 'vehicle_unavailable'
      | 'route_hazard'
      | 'increased_demand'
      | 'delivery_delay';
    title: string;
    description: string;
    triggeredAt: string;
    reoptimized: boolean;
  }[];
  useSimulatedWeather: boolean;
}

export interface SystemConfigStatus {
  supabaseConfigured: boolean;
  geminiConfigured: boolean;
  geminiModel: string;
  openMeteoBaseUrl: string;
  osrmBaseUrl: string;
  mode: 'supabase_connected' | 'local_simulation_store';
  missingEnvWarnings: string[];
}

export interface AnalyticsSummary {
  activeMissions: number;
  pendingRequests: number;
  totalRequests: number;
  availableSuppliers: number;
  totalSuppliers: number;
  availableVehicles: number;
  totalVehicles: number;
  resourcesRequested: number;
  resourcesAllocated: number;
  fulfillmentRatePct: number;
  deliveriesInProgress: number;
  deliveriesCompleted: number;
  deliveriesDelayed: number;
  activeHazards: number;
  shortageAlerts: {
    inventoryId: string;
    supplierName: string;
    category: ResourceCategory;
    availableQuantity: number;
    reorderThreshold: number;
    unit: string;
  }[];
  inventoryByCategory: {
    category: ResourceCategory;
    available: number;
    reserved: number;
    requested: number;
  }[];
  orderStatusBreakdown: { status: OrderStatus; count: number }[];
  fleetUtilization: { status: string; count: number }[];
}

export interface WorkspaceSnapshot {
  missions: EmergencyMission[];
  reliefCenters: ReliefCenter[];
  suppliers: Supplier[];
  inventory: SupplierInventoryItem[];
  inventoryTransactions: InventoryTransaction[];
  requests: SupplyRequest[];
  vehicles: Vehicle[];
  orders: DeliveryOrder[];
  roadHazards: RoadHazard[];
  weatherObservations: WeatherObservation[];
  agentRuns: AgentRunRecord[];
  latestAgents: Record<AgentName, AgentRunRecord | null>;
  agentMessages: AgentMessage[];
  optimizationResults: OptimizationResult[];
  shelters: ShelterRecord[];
  volunteers: VolunteerRecord[];
  sosRequests: SosRequest[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
  simulation: SimulationState;
  analytics: AnalyticsSummary;
  system: SystemConfigStatus;
}
