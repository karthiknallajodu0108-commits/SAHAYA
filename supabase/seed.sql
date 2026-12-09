-- ============================================================================
-- SAHAYA Seed Script: Krishna River Basin Monsoon Flood Scenario (Simulated)
-- ============================================================================
-- Seeds 1 organization, 1 active flood mission, 3 relief centers, 5 suppliers,
-- 6 vehicles, multi-category inventory, known road hazards, and initial requests
-- across Vijayawada & Mangalagiri, Andhra Pradesh, India.

WITH org AS (
  INSERT INTO public.organizations (id, name, region, contact_email)
  VALUES (
    '11111111-1111-4111-8111-111111111111',
    'Andhra Pradesh Emergency Logistics Command',
    'Vijayawada — Krishna River Basin, Andhra Pradesh, India',
    'ops@sahaya-demo.local'
  )
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, region = EXCLUDED.region, contact_email = EXCLUDED.contact_email
  RETURNING id
),
mission AS (
  INSERT INTO public.emergency_missions (id, organization_id, code, title, emergency_type, region, status, severity, is_simulated, summary)
  VALUES (
    '22222222-2222-4222-8222-222222222222',
    '11111111-1111-4111-8111-111111111111',
    'MSN-FLD-2026-01',
    'Krishna River Basin Monsoon Flood Relief',
    'Severe Flooding',
    'Vijayawada & Guntur Corridor, Andhra Pradesh',
    'active',
    'critical',
    TRUE,
    'Simulated multi-zone monsoon flood coordination scenario across 3 relief hubs, 5 regional suppliers, and 6 relief vehicles in Andhra Pradesh, India.'
  )
  ON CONFLICT (id) DO NOTHING
  RETURNING id
)
INSERT INTO public.relief_centers (id, organization_id, code, name, address, lat, lng, capacity, current_occupancy, contact_name, contact_phone, status, elevation_meters, is_simulated)
VALUES
  ('33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111111', 'RC-NORTH', 'Ajit Singh Nagar Flood Relief Center', 'Ajit Singh Nagar Main Rd, Vijayawada, AP 520015', 16.5418, 80.6425, 650, 540, 'Ananya Rao', '+91-866-255-0141', 'critical_need', 17.5, TRUE),
  ('33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111111', 'RC-RIVER', 'Bhavanipuram & Prakasam Barrage Relief Hub', 'Bhavanipuram Canal Rd, Vijayawada, AP 520012', 16.5192, 80.5876, 480, 412, 'Karthik Reddy', '+91-866-255-0142', 'at_capacity', 14.2, TRUE),
  ('33333333-3333-4333-8333-333333333303', '11111111-1111-4111-8111-111111111111', 'RC-SOUTH', 'Mangalagiri Regional Aid & Shelter Depot', 'NH-16 Service Rd, Mangalagiri, Guntur, AP 522503', 16.4307, 80.5681, 520, 295, 'Priya Sharma', '+91-866-255-0143', 'operational', 42.0, TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.suppliers (id, organization_id, code, name, address, lat, lng, availability_status, max_daily_dispatch_units, lead_time_minutes, contact_name, contact_phone, is_simulated)
VALUES
  ('44444444-4444-4444-8444-444444444401', '11111111-1111-4111-8111-111111111111', 'SUP-AQUA', 'Krishna Valley Water & Provisions Depot', 'Autonagar Industrial Estate, Vijayawada, AP 520007', 16.4971, 80.6845, 'available', 2400, 18, 'Vikram Naidu', '+91-866-255-0201', TRUE),
  ('44444444-4444-4444-8444-444444444402', '11111111-1111-4111-8111-111111111111', 'SUP-MED', 'Deccan MedCore Clinical Logistics', 'MG Road, Benz Circle, Vijayawada, AP 520010', 16.4998, 80.6562, 'available', 1200, 15, 'Dr. Meera Krishnan', '+91-866-255-0202', TRUE),
  ('44444444-4444-4444-8444-444444444403', '11111111-1111-4111-8111-111111111111', 'SUP-NDRF', 'Andhra State Humanitarian Logistics Warehouse', 'Gannavaram Logistics Park, NH-16, AP 521101', 16.5396, 80.7955, 'available', 3000, 22, 'Suresh Babu', '+91-866-255-0203', TRUE),
  ('44444444-4444-4444-8444-444444444404', '11111111-1111-4111-8111-111111111111', 'SUP-RESQ', 'Godavari Swift-Water & Rescue Equipment Hub', 'Ibrahimpatnam Staging Yard, Vijayawada, AP 521456', 16.5882, 80.5284, 'limited', 950, 25, 'Divya Menon', '+91-866-255-0204', TRUE),
  ('44444444-4444-4444-8444-444444444405', '11111111-1111-4111-8111-111111111111', 'SUP-HIGH', 'Guntur Highland Relief Staging Center', 'Kaza Toll Logistics Hub, NH-16, Guntur, AP 522503', 16.3958, 80.5412, 'available', 2100, 30, 'Ravi Teja', '+91-866-255-0205', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.vehicles (id, organization_id, vehicle_code, name, vehicle_type, capacity_units, max_payload_kg, current_lat, current_lng, base_location, availability, delivery_status, fuel_percent, is_simulated_position)
VALUES
  ('55555555-5555-4555-8555-555555555501', '11111111-1111-4111-8111-111111111111', 'SH-TRK-01', 'High-Clearance Carrier Alpha', 'High-Clearance 4x4 Truck', 600, 4800, 16.4985, 80.6810, 'Autonagar Industrial Yard', 'available', 'Standby — Ready', 94, TRUE),
  ('55555555-5555-4555-8555-555555555502', '11111111-1111-4111-8111-111111111111', 'SH-MED-02', 'Cold-Chain Medical Unit Bravo', 'Refrigerated Medical Van', 320, 2200, 16.5015, 80.6540, 'Benz Circle Medical Hub', 'available', 'Standby — Ready', 88, TRUE),
  ('55555555-5555-4555-8555-555555555503', '11111111-1111-4111-8111-111111111111', 'SH-HVY-03', 'Heavy Relief Cargo Charlie', 'Heavy Cargo Carrier', 1100, 9500, 16.5370, 80.7880, 'Gannavaram NH-16 Warehouse', 'available', 'Standby — Ready', 91, TRUE),
  ('55555555-5555-4555-8555-555555555504', '11111111-1111-4111-8111-111111111111', 'SH-AMP-04', 'Amphibious Flood Unit Delta', 'Amphibious Rescue Truck', 420, 3500, 16.5840, 80.5330, 'Ibrahimpatnam Flood Base', 'available', 'Standby — Ready', 86, TRUE),
  ('55555555-5555-4555-8555-555555555505', '11111111-1111-4111-8111-111111111111', 'SH-VAN-05', 'Rapid Aid Utility Echo', 'Utility Relief Van', 480, 2900, 16.4010, 80.5460, 'Kaza NH-16 Staging Post', 'available', 'Standby — Ready', 97, TRUE),
  ('55555555-5555-4555-8555-555555555506', '11111111-1111-4111-8111-111111111111', 'SH-SUV-06', 'Scout & Triage Unit Foxtrot', 'Rapid Response SUV', 180, 1100, 16.5165, 80.6310, 'Eluru Road Command Post', 'available', 'Standby — Ready', 82, TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.road_hazards (id, organization_id, title, hazard_type, severity, lat, lng, radius_meters, description, reported_by, active, is_simulated)
VALUES
  ('66666666-6666-4666-8666-666666666601', '11111111-1111-4111-8111-111111111111', 'Budameru Rivulet Low-Water Crossing', 'flooded_road', 'high', 16.5352, 80.6512, 650, 'Reported standing floodwater along Budameru canal bund road; manual operator closure logged. Verify locally before transit.', 'APSDMA Flood Control Cell', TRUE, TRUE),
  ('66666666-6666-4666-8666-666666666602', '11111111-1111-4111-8111-111111111111', 'Prakasam Barrage Approach Waterlogging', 'debris', 'medium', 16.5068, 80.6048, 400, 'Surface waterlogging and fallen branches restricting eastbound barrage approach lane; expect reduced throughput.', 'Field Scout Unit 06', TRUE, TRUE)
ON CONFLICT (id) DO NOTHING;
