# SAHAYA Architecture

## System Overview

SAHAYA is an independent, full-stack emergency response and relief supply-chain coordination platform designed to run locally in VS Code and deploy freely on GitHub, Vercel (frontend), Render (Node.js backend), and Supabase (PostgreSQL + Auth + RLS).

## Multi-Agent Coordination Pipeline

The **Master Orchestrator** (`backend/src/orchestrator/masterOrchestrator.ts`) executes a deterministic 13-step operational pipeline across six specialized backend agents:

1. **Receive Emergency Request** — Prioritizes pending relief requests (`critical` -> `high` -> `medium` -> `low`).
2. **Weather Intelligence Agent** (`backend/src/agents/weatherAgent.ts`) — Calls Open-Meteo (`/v1/forecast`) for each relief center, evaluates rainfall/wind thresholds, and surfaces honest error notices or clearly labeled `SIMULATED` fallback weather. Never claims weather data proves road passability or flood depth.
3. **Supply Intelligence Agent** (`backend/src/agents/supplyAgent.ts`) — Searches active suppliers, calculates unreserved inventory, compares lead times and capacities, and identifies shortages.
4. **Fleet Management Agent** (`backend/src/agents/fleetAgent.ts`) — Evaluates available vehicles, payload/unit capacities, and cargo-type fit (e.g., refrigerated vans for medical supplies, amphibious units for rescue gear).
5. **Route Intelligence Agent** (`backend/src/agents/routeAgent.ts`) — Queries OSRM (`router.project-osrm.org`) for candidate OpenStreetMap driving routes and checks intersections against recorded road hazards and manual closures. Never claims routes are verified safe.
6. **Optimization Agent** (`backend/src/agents/optimizationAgent.ts`) — Evaluates feasible `(supplier, vehicle, route)` combinations, requests structured JSON advice from Google Gemini (`gemini-4-hydrogen`) on the server when `GEMINI_API_KEY` is configured, and enforces **mandatory deterministic backend validation** before any allocation is approved. Falls back cleanly to deterministic multi-factor scoring when Gemini is unavailable.
7. **Delivery Operations Agent** (`backend/src/agents/deliveryAgent.ts`) — Executes atomic stock reservations (blocking negative stock, over-reservation, and duplicate order reservations), assigns vehicles safely (preventing double-booking), generates simulated delivery orders, records tracking events, and supports full reoptimization when dynamic disruptions occur.

## Data Provenance Contract

Every view and API payload distinguishes between:
- **Live API**: Open-Meteo forecasts, OSRM road geometries, Nominatim geocoding.
- **Database Record**: Requests, suppliers, inventory ledgers, hazards, audit logs.
- **Simulated Data**: Flood simulation telemetry, vehicle GPS progression, simulated storm weather, and simulated delivery dispatches.
- **AI Recommendation (Validated)**: Gemini structured optimization guidance verified by deterministic backend constraints.

## Security Boundaries

- `GEMINI_API_KEY` and `SUPABASE_SECRET_KEY` exist exclusively on the backend.
- Browser clients receive only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
- All `/api/*` operational routes require server-verified Bearer authentication and enforce role-based access control (`admin`, `coordinator`, `dispatcher`, `viewer`).
- Supabase migrations (`supabase/migrations/001_initial_schema.sql` and `002_rls_and_functions.sql`) enforce Row Level Security (RLS), organization scoping, and atomic `FOR UPDATE` PostgreSQL reservation RPCs.
