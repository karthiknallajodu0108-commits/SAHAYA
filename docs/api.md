# SAHAYA REST API Reference

All endpoints except `/api/health`, `/api/system/status`, and `/api/auth/{signup,login,recover,recover/confirm,demo-session}` require an `Authorization: Bearer <token>` header.

## Authentication & Organization
- `POST /api/auth/signup` — Register a new operator account (`email`, `password`, `fullName`, `organizationName`).
- `POST /api/auth/login` — Sign in with email and password.
- `POST /api/auth/logout` — Revoke current session token.
- `POST /api/auth/recover` — Request password recovery (Supabase Auth email or local simulation code).
- `POST /api/auth/recover/confirm` — Confirm local password reset with verification code.
- `GET /api/auth/me` — Fetch current user profile, organization, and team roster.
- `PATCH /api/auth/profile` — Update own name or operational title.
- `PATCH /api/auth/organization` — Update organization details (`admin`, `coordinator`).
- `PATCH /api/auth/members/:id/role` — Update member RBAC role (`admin`).

## Operational Workspace & Multi-Agent Orchestrator
- `GET /api/health` — Backend health check and safe configuration flags.
- `GET /api/workspace` — Consolidated operational snapshot (missions, requests, suppliers, inventory, fleet, orders, hazards, weather, agents, analytics).
- `POST /api/orchestrator/run` — Execute Master Orchestrator across pending requests or a specific `requestId`.
- `POST /api/orchestrator/reoptimize` — Release disrupted/delayed orders and reoptimize allocations.
- `GET /api/agents` — Latest status for all 7 agents, run history, and inter-agent messages.

## Relief Requests, Suppliers, Inventory & Fleet
- `GET /api/requests`, `POST /api/requests`, `PATCH /api/requests/:id`, `POST /api/requests/:id/cancel`
- `POST /api/suppliers`, `PATCH /api/suppliers/:id/status`
- `POST /api/inventory`, `PATCH /api/inventory/:id/adjust` (validates non-negative & reserved bounds)
- `POST /api/vehicles`, `PATCH /api/vehicles/:id/availability`

## Routing, Weather, Deliveries, Shelters & Simulation
- `POST /api/routes/calculate` — OSRM candidate route calculation with road hazard checks.
- `GET /api/geocode?q=...` — Nominatim address geocoding.
- `POST /api/hazards`, `PATCH /api/hazards/:id/toggle`
- `PATCH /api/orders/:id/status` — Advance or update simulated delivery order lifecycle.
- `POST /api/weather/refresh` — Fetch live Open-Meteo forecasts or toggle simulated storm weather.
- `POST /api/relief-centers`, `POST /api/sos`, `PATCH /api/sos/:id/status`
- `PATCH /api/notifications/:id/read`, `POST /api/notifications/mark-all-read`
- `POST /api/simulation/{start,pause,resume,reset,run-again,event}`
