# SAHAYA Setup & Independent Deployment Guide

## 1. Local Setup in VS Code

1. Clone or open the repository in VS Code.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` (and optionally `backend/.env.example` -> `backend/.env`, `frontend/.env.example` -> `frontend/.env`):
   ```bash
   cp .env.example .env
   ```
4. Replace placeholder values in `.env` with your own credentials:
   - `GEMINI_API_KEY` (server-side only — never prefix with `VITE_`)
   - `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`
5. Start the full-stack development server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.
6. Run automated tests and production build checks:
   ```bash
   npm test
   npm run lint
   npm run build
   ```

## 2. Applying Supabase SQL Migrations

1. Create a free Supabase project at `https://supabase.com`.
2. Open the **SQL Editor** in your Supabase Dashboard (or install the Supabase CLI).
3. Run the migration files in order:
   - `supabase/migrations/001_initial_schema.sql` (creates all 26 tables, constraints, and indexes)
   - `supabase/migrations/002_rls_and_functions.sql` (enables RLS, organization policies, and atomic inventory/vehicle RPC functions)
   - `supabase/seed.sql` (optional: seeds the reproducible flood emergency demo scenario)

## 3. Pushing to Your Own GitHub Repository

```bash
git init
git add .
git status   # Verify no .env files are staged!
git commit -m "Initial commit: SAHAYA autonomous emergency logistics platform"
git branch -M main
git remote add origin https://github.com/<your-username>/sahaya.git
git push -u origin main
```

## 4. Free Production Deployment

### Backend (Render)
1. Connect your GitHub repo on Render and select **Web Service** (or use `render.yaml`).
2. Build Command: `npm install && npm run build`
3. Start Command: `npm start`
4. Add environment variables in Render dashboard: `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CORS_ORIGIN=https://<your-vercel-domain>.vercel.app`, `NODE_ENV=production`.

### Frontend (Vercel)
1. Import your GitHub repo in Vercel (`vercel.json` handles SPA routing).
2. Build Command: `npm run build`, Output Directory: `dist`.
3. Add environment variables in Vercel:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`
