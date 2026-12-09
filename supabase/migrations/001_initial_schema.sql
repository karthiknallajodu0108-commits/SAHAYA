-- ============================================================================
-- RESQGRID PostgreSQL / Supabase Migration 001: Core Schema (26 Tables)
-- ============================================================================
-- Run this migration in the Supabase SQL Editor or via `supabase db push`.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. organizations
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. profiles (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  title TEXT DEFAULT 'Emergency Operations Coordinator',
  default_organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. organization_members
CREATE TABLE IF NOT EXISTS public.organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'coordinator', 'dispatcher', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_org_members_user ON public.organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org ON public.organization_members(organization_id);

-- 4. emergency_missions
CREATE TABLE IF NOT EXISTS public.emergency_missions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  emergency_type TEXT NOT NULL,
  region TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'monitoring', 'paused', 'completed')),
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  summary TEXT DEFAULT '',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, code)
);
CREATE INDEX IF NOT EXISTS idx_missions_org_status ON public.emergency_missions(organization_id, status);

-- 5. relief_centers
CREATE TABLE IF NOT EXISTS public.relief_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  capacity INTEGER NOT NULL CHECK (capacity >= 0),
  current_occupancy INTEGER NOT NULL DEFAULT 0 CHECK (current_occupancy >= 0),
  contact_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('operational', 'at_capacity', 'critical_need', 'standby')),
  elevation_meters NUMERIC(8,2) DEFAULT 0,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_relief_centers_org ON public.relief_centers(organization_id);

-- 6. suppliers
CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  availability_status TEXT NOT NULL CHECK (availability_status IN ('available', 'limited', 'unavailable')),
  max_daily_dispatch_units INTEGER NOT NULL CHECK (max_daily_dispatch_units >= 0),
  lead_time_minutes INTEGER NOT NULL DEFAULT 25 CHECK (lead_time_minutes >= 0),
  contact_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_suppliers_org_status ON public.suppliers(organization_id, availability_status);

-- 7. supplier_inventory
CREATE TABLE IF NOT EXISTS public.supplier_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (
    category IN (
      'Drinking water',
      'Food',
      'Medical supplies',
      'Emergency kits',
      'Blankets',
      'Hygiene supplies',
      'Rescue equipment'
    )
  ),
  unit TEXT NOT NULL,
  total_quantity INTEGER NOT NULL CHECK (total_quantity >= 0),
  reserved_quantity INTEGER NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  available_quantity INTEGER GENERATED ALWAYS AS (total_quantity - reserved_quantity) STORED,
  reorder_threshold INTEGER NOT NULL DEFAULT 50 CHECK (reorder_threshold >= 0),
  unit_weight_kg NUMERIC(8,2) NOT NULL DEFAULT 1.0 CHECK (unit_weight_kg > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_inventory_no_over_reservation CHECK (reserved_quantity <= total_quantity),
  UNIQUE (supplier_id, category)
);
CREATE INDEX IF NOT EXISTS idx_inventory_supplier_cat ON public.supplier_inventory(supplier_id, category);

-- 8. supply_requests
CREATE TABLE IF NOT EXISTS public.supply_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  mission_id UUID REFERENCES public.emergency_missions(id) ON DELETE SET NULL,
  relief_center_id UUID NOT NULL REFERENCES public.relief_centers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  emergency_type TEXT NOT NULL,
  location TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  priority TEXT NOT NULL CHECK (priority IN ('critical', 'high', 'medium', 'low')),
  category TEXT NOT NULL CHECK (
    category IN (
      'Drinking water',
      'Food',
      'Medical supplies',
      'Emergency kits',
      'Blankets',
      'Hygiene supplies',
      'Rescue equipment'
    )
  ),
  required_quantity INTEGER NOT NULL CHECK (required_quantity > 0),
  allocated_quantity INTEGER NOT NULL DEFAULT 0 CHECK (allocated_quantity >= 0),
  unit TEXT NOT NULL DEFAULT 'units',
  deadline TIMESTAMPTZ NOT NULL,
  instructions TEXT DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('pending', 'planning', 'allocated', 'in_transit', 'fulfilled', 'delayed', 'cancelled')),
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_requests_org_status ON public.supply_requests(organization_id, status, priority);

-- 9. vehicles
CREATE TABLE IF NOT EXISTS public.vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  vehicle_code TEXT NOT NULL,
  name TEXT NOT NULL,
  vehicle_type TEXT NOT NULL,
  capacity_units INTEGER NOT NULL CHECK (capacity_units > 0),
  max_payload_kg INTEGER NOT NULL CHECK (max_payload_kg > 0),
  current_lat DOUBLE PRECISION NOT NULL,
  current_lng DOUBLE PRECISION NOT NULL,
  base_location TEXT NOT NULL,
  availability TEXT NOT NULL CHECK (availability IN ('available', 'assigned', 'in_transit', 'maintenance', 'unavailable')),
  assigned_mission_id UUID REFERENCES public.emergency_missions(id) ON DELETE SET NULL,
  delivery_status TEXT NOT NULL DEFAULT 'Standby',
  fuel_percent INTEGER NOT NULL DEFAULT 100 CHECK (fuel_percent BETWEEN 0 AND 100),
  is_simulated_position BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, vehicle_code)
);
CREATE INDEX IF NOT EXISTS idx_vehicles_org_avail ON public.vehicles(organization_id, availability);

-- 10. vehicle_locations
CREATE TABLE IF NOT EXISTS public.vehicle_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  speed_kmh NUMERIC(6,2) DEFAULT 0,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_vehicle_locations_vehicle ON public.vehicle_locations(vehicle_id, recorded_at DESC);

-- 11. supply_orders
CREATE TABLE IF NOT EXISTS public.supply_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  order_code TEXT NOT NULL,
  mission_id UUID REFERENCES public.emergency_missions(id) ON DELETE SET NULL,
  request_id UUID NOT NULL REFERENCES public.supply_requests(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  destination_center_id UUID NOT NULL REFERENCES public.relief_centers(id) ON DELETE RESTRICT,
  category TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN (
      'Pending',
      'Planning',
      'Stock Reserved',
      'Vehicle Assigned',
      'Dispatched — Simulated',
      'In Transit — Simulated',
      'Delivered — Simulated',
      'Delayed',
      'Failed',
      'Cancelled'
    )
  ),
  progress_percent INTEGER NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
  estimated_arrival TIMESTAMPTZ,
  delay_reason TEXT,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, order_code)
);
CREATE INDEX IF NOT EXISTS idx_orders_org_status ON public.supply_orders(organization_id, status);

-- 12. inventory_transactions
CREATE TABLE IF NOT EXISTS public.inventory_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  inventory_id UUID NOT NULL REFERENCES public.supplier_inventory(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.supply_orders(id) ON DELETE SET NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('reserve', 'release', 'restock', 'consume', 'adjust')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  previous_available INTEGER NOT NULL,
  new_available INTEGER NOT NULL,
  actor TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inv_tx_inventory ON public.inventory_transactions(inventory_id, created_at DESC);

-- 13. delivery_assignments (prevents duplicate active vehicle assignment)
CREATE TABLE IF NOT EXISTS public.delivery_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  order_id UUID NOT NULL UNIQUE REFERENCES public.supply_orders(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  released_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_vehicle_assignment
  ON public.delivery_assignments(vehicle_id)
  WHERE active = TRUE;

-- 14. delivery_tracking
CREATE TABLE IF NOT EXISTS public.delivery_tracking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.supply_orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  note TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_delivery_tracking_order ON public.delivery_tracking(order_id, recorded_at DESC);

-- 15. delivery_routes
CREATE TABLE IF NOT EXISTS public.delivery_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.supply_orders(id) ON DELETE CASCADE,
  origin_lat DOUBLE PRECISION NOT NULL,
  origin_lng DOUBLE PRECISION NOT NULL,
  destination_lat DOUBLE PRECISION NOT NULL,
  destination_lng DOUBLE PRECISION NOT NULL,
  distance_km NUMERIC(10,2) NOT NULL,
  duration_minutes NUMERIC(10,2) NOT NULL,
  geometry_json JSONB NOT NULL,
  hazard_warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  source TEXT NOT NULL CHECK (source IN ('osrm_live', 'osrm_fallback_simulated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. road_hazards
CREATE TABLE IF NOT EXISTS public.road_hazards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  hazard_type TEXT NOT NULL CHECK (hazard_type IN ('flooded_road', 'bridge_closure', 'debris', 'landslide', 'power_line')),
  severity TEXT NOT NULL CHECK (severity IN ('high', 'medium', 'low')),
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  radius_meters INTEGER NOT NULL DEFAULT 500 CHECK (radius_meters > 0),
  description TEXT NOT NULL,
  reported_by TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_road_hazards_org_active ON public.road_hazards(organization_id, active);

-- 17. agent_runs
CREATE TABLE IF NOT EXISTS public.agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  orchestration_id UUID NOT NULL,
  agent_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Idle', 'Running', 'Completed', 'Failed', 'Waiting')),
  current_task TEXT NOT NULL,
  input_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  decisions JSONB NOT NULL DEFAULT '[]'::jsonb,
  errors JSONB NOT NULL DEFAULT '[]'::jsonb,
  used_gemini BOOLEAN NOT NULL DEFAULT FALSE,
  ai_fallback_reason TEXT,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_agent_runs_orch ON public.agent_runs(orchestration_id, started_at DESC);

-- 18. agent_messages
CREATE TABLE IF NOT EXISTS public.agent_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  orchestration_id UUID NOT NULL,
  from_agent TEXT NOT NULL,
  to_agent TEXT NOT NULL,
  message_type TEXT NOT NULL CHECK (message_type IN ('dispatch', 'data_handoff', 'validation', 'warning', 'reoptimization')),
  summary TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_agent_messages_orch ON public.agent_messages(orchestration_id, created_at DESC);

-- 19. optimization_results
CREATE TABLE IF NOT EXISTS public.optimization_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  orchestration_id UUID NOT NULL,
  request_id UUID NOT NULL REFERENCES public.supply_requests(id) ON DELETE CASCADE,
  selected_supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  selected_vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  allocated_quantity INTEGER NOT NULL DEFAULT 0,
  shortage_quantity INTEGER NOT NULL DEFAULT 0,
  estimated_distance_km NUMERIC(10,2) DEFAULT 0,
  estimated_duration_min NUMERIC(10,2) DEFAULT 0,
  ai_recommendation_used BOOLEAN NOT NULL DEFAULT FALSE,
  ai_rationale TEXT DEFAULT '',
  deterministic_validation_passed BOOLEAN NOT NULL DEFAULT TRUE,
  validation_notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. weather_observations
CREATE TABLE IF NOT EXISTS public.weather_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  relief_center_id UUID REFERENCES public.relief_centers(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  temperature_c NUMERIC(6,2),
  precipitation_mm NUMERIC(8,2),
  rainfall_next_24h_mm NUMERIC(8,2),
  wind_speed_kmh NUMERIC(6,2),
  wind_gusts_kmh NUMERIC(6,2),
  weather_code INTEGER,
  condition_summary TEXT,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('high', 'moderate', 'low')),
  data_source TEXT NOT NULL CHECK (data_source IN ('open_meteo_live', 'simulated_weather')),
  observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. weather_alerts
CREATE TABLE IF NOT EXISTS public.weather_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  relief_center_id UUID REFERENCES public.relief_centers(id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK (severity IN ('high', 'moderate', 'low')),
  headline TEXT NOT NULL,
  advisory TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

-- 22. shelters
CREATE TABLE IF NOT EXISTS public.shelters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  relief_center_id UUID NOT NULL REFERENCES public.relief_centers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  zone TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity >= 0),
  occupants INTEGER NOT NULL DEFAULT 0 CHECK (occupants >= 0),
  medical_staff_on_site INTEGER NOT NULL DEFAULT 0,
  power_status TEXT NOT NULL CHECK (power_status IN ('grid', 'generator', 'low_fuel')),
  water_status TEXT NOT NULL CHECK (water_status IN ('adequate', 'low', 'critical')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 23. volunteers
CREATE TABLE IF NOT EXISTS public.volunteers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  assigned_center_id UUID REFERENCES public.relief_centers(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  specialty TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'standby', 'off_duty')),
  phone TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 24. sos_requests
CREATE TABLE IF NOT EXISTS public.sos_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  caller_name TEXT NOT NULL,
  location_text TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  people_affected INTEGER NOT NULL CHECK (people_affected > 0),
  urgency TEXT NOT NULL CHECK (urgency IN ('critical', 'high', 'medium', 'low')),
  description TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'triaged', 'linked_to_request', 'resolved')),
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 25. notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical', 'success')),
  category TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_org_read ON public.notifications(organization_id, is_read, created_at DESC);

-- 26. audit_logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_org_time ON public.audit_logs(organization_id, created_at DESC);
