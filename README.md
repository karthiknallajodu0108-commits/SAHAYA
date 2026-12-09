# SAHAYA

**Autonomous Emergency Response & Supply Chain Intelligence Platform**

SAHAYA coordinates emergency relief requests, weather risk analysis, supplier inventory validation, fleet matching, OSRM candidate routing, multi-agent resource optimization, and simulated delivery tracking during floods and supply-chain disruptions.

## Key Capabilities

- **6 Specialized Backend AI Agents + Master Orchestrator**: Weather Intelligence (Open-Meteo), Supply Intelligence, Fleet Management, Route Intelligence (OSRM + road hazards), Optimization (Google Gemini structured JSON + mandatory deterministic backend validation), and Delivery Operations.
- **15 Operational Pages**: Emergency Overview Dashboard, Relief Request Management, AI Agent Center, Supply Network, Supplier Directory, Resource Inventory, Fleet Management, Live Vehicle Map (Leaflet), Route Optimization, Delivery Operations, Weather Intelligence, Shelters & Relief Centers, Analytics & Reports (Recharts + CSV export), Notifications, and Settings.
- **Reproducible Flood Emergency Simulation**: Start, Pause, Resume, Reset, Run Again, plus 5 dynamic disruption events (Supplier Offline, Vehicle Fault, Bridge Flood Closure, Evacuee Demand Surge, Transit Delay) that trigger automatic multi-agent reoptimization.
- **Supabase Ready**: Complete 26-table SQL schema, Row Level Security policies, atomic `FOR UPDATE` inventory reservation and vehicle allocation functions, and reproducible seed script under `supabase/`.
- **Strict Security**: `GEMINI_API_KEY` and `SUPABASE_SECRET_KEY` remain server-side only; zero hardcoded credentials; rate limiting, Zod validation, RBAC, and deterministic fallback if Gemini or external APIs are unavailable.

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

Run tests and build verification:

```bash
npm test
npm run lint
npm run build
```

See `docs/setup.md`, `docs/architecture.md`, and `docs/api.md` for full local setup, Supabase migration instructions, GitHub push commands, and Vercel/Render deployment steps.
