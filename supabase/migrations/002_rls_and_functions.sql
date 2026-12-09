-- ============================================================================
-- RESQGRID PostgreSQL / Supabase Migration 002: RLS Policies & Atomic RPCs
-- ============================================================================

-- Helper: Check whether the authenticated user belongs to an organization
CREATE OR REPLACE FUNCTION public.is_org_member(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = target_org_id
      AND om.user_id = auth.uid()
  );
$$;

-- Helper: Check whether user holds an elevated role in the organization
CREATE OR REPLACE FUNCTION public.has_org_role(target_org_id UUID, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = target_org_id
      AND om.user_id = auth.uid()
      AND om.role = ANY(allowed_roles)
  );
$$;

-- Atomic Inventory Reservation (prevents negative stock, over-reservation, and race conditions)
CREATE OR REPLACE FUNCTION public.reserve_supplier_inventory(
  p_organization_id UUID,
  p_inventory_id UUID,
  p_order_id UUID,
  p_quantity INTEGER,
  p_actor TEXT,
  p_reason TEXT DEFAULT 'Orchestrated emergency reservation'
)
RETURNS TABLE (
  inventory_id UUID,
  previous_available INTEGER,
  new_available INTEGER,
  reserved_quantity INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_row public.supplier_inventory%ROWTYPE;
  v_prev_avail INTEGER;
  v_new_avail INTEGER;
BEGIN
  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'Reservation quantity must be greater than zero';
  END IF;

  -- Lock inventory row FOR UPDATE to prevent race conditions and duplicate over-reservations
  SELECT * INTO v_row
  FROM public.supplier_inventory
  WHERE id = p_inventory_id
    AND organization_id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory record % not found for organization', p_inventory_id;
  END IF;

  -- Prevent duplicate reservation for the exact same order
  IF p_order_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.inventory_transactions
    WHERE inventory_id = p_inventory_id
      AND order_id = p_order_id
      AND tx_type = 'reserve'
  ) THEN
    RAISE EXCEPTION 'Duplicate reservation blocked for order %', p_order_id;
  END IF;

  v_prev_avail := v_row.total_quantity - v_row.reserved_quantity;
  IF v_prev_avail < p_quantity THEN
    RAISE EXCEPTION 'Insufficient stock: requested %, available %', p_quantity, v_prev_avail;
  END IF;

  UPDATE public.supplier_inventory
  SET reserved_quantity = reserved_quantity + p_quantity,
      updated_at = NOW()
  WHERE id = p_inventory_id;

  v_new_avail := v_prev_avail - p_quantity;

  INSERT INTO public.inventory_transactions (
    organization_id, inventory_id, supplier_id, order_id,
    tx_type, quantity, previous_available, new_available, actor, reason
  ) VALUES (
    p_organization_id, p_inventory_id, v_row.supplier_id, p_order_id,
    'reserve', p_quantity, v_prev_avail, v_new_avail, p_actor, p_reason
  );

  RETURN QUERY SELECT p_inventory_id, v_prev_avail, v_new_avail, v_row.reserved_quantity + p_quantity;
END;
$$;

-- Safe Atomic Vehicle Allocation (prevents double-booking any vehicle)
CREATE OR REPLACE FUNCTION public.assign_vehicle_safely(
  p_organization_id UUID,
  p_vehicle_id UUID,
  p_order_id UUID,
  p_mission_id UUID,
  p_required_units INTEGER
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_vehicle public.vehicles%ROWTYPE;
  v_assignment_id UUID;
BEGIN
  SELECT * INTO v_vehicle
  FROM public.vehicles
  WHERE id = p_vehicle_id
    AND organization_id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vehicle % not found', p_vehicle_id;
  END IF;

  IF v_vehicle.availability <> 'available' THEN
    RAISE EXCEPTION 'Vehicle % is not available (current state: %)', v_vehicle.vehicle_code, v_vehicle.availability;
  END IF;

  IF v_vehicle.capacity_units < p_required_units THEN
    RAISE EXCEPTION 'Vehicle % capacity (%) is less than required units (%)', v_vehicle.vehicle_code, v_vehicle.capacity_units, p_required_units;
  END IF;

  INSERT INTO public.delivery_assignments (organization_id, order_id, vehicle_id, active)
  VALUES (p_organization_id, p_order_id, p_vehicle_id, TRUE)
  RETURNING id INTO v_assignment_id;

  UPDATE public.vehicles
  SET availability = 'assigned',
      assigned_mission_id = p_mission_id,
      delivery_status = 'Vehicle Assigned',
      updated_at = NOW()
  WHERE id = p_vehicle_id;

  RETURN v_assignment_id;
END;
$$;

-- Enable Row Level Security on all 26 tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'organizations', 'profiles', 'organization_members', 'emergency_missions',
    'relief_centers', 'suppliers', 'supplier_inventory', 'inventory_transactions',
    'supply_requests', 'supply_orders', 'vehicles', 'vehicle_locations',
    'delivery_assignments', 'delivery_tracking', 'delivery_routes', 'road_hazards',
    'agent_runs', 'agent_messages', 'optimization_results', 'weather_observations',
    'weather_alerts', 'shelters', 'volunteers', 'sos_requests',
    'notifications', 'audit_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

-- Profiles: users can view and update their own profile
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (id = auth.uid());
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (id = auth.uid());

-- Organizations & Memberships
CREATE POLICY "orgs_select_member" ON public.organizations
  FOR SELECT USING (public.is_org_member(id));
CREATE POLICY "org_members_select_same_org" ON public.organization_members
  FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "org_members_manage_admin" ON public.organization_members
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['admin']));

-- Apply standard org-scoped SELECT + role-gated WRITE policies on operational tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'emergency_missions', 'relief_centers', 'suppliers', 'supplier_inventory',
    'inventory_transactions', 'supply_requests', 'supply_orders', 'vehicles',
    'vehicle_locations', 'delivery_assignments', 'delivery_tracking',
    'delivery_routes', 'road_hazards', 'agent_runs', 'agent_messages',
    'optimization_results', 'weather_observations', 'weather_alerts',
    'shelters', 'volunteers', 'sos_requests', 'notifications', 'audit_logs'
  ]
  LOOP
    EXECUTE format(
      'CREATE POLICY "%s_org_read" ON public.%I FOR SELECT USING (public.is_org_member(organization_id));',
      tbl, tbl
    );
    EXECUTE format(
      'CREATE POLICY "%s_org_write" ON public.%I FOR ALL USING (public.has_org_role(organization_id, ARRAY[''admin'',''coordinator'',''dispatcher''])) WITH CHECK (public.has_org_role(organization_id, ARRAY[''admin'',''coordinator'',''dispatcher'']));',
      tbl, tbl
    );
  END LOOP;
END $$;
