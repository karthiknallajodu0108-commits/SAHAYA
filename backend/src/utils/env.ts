import crypto from 'node:crypto';
import type { SystemConfigStatus } from '../types/domain.ts';

function isConfiguredValue(val: string | undefined): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith('your_') ||
    trimmed.startsWith('MY_') ||
    trimmed.includes('your-project-ref')
  ) {
    return false;
  }
  return true;
}

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

export interface AppEnv {
  port: number;
  corsOrigin: string;
  geminiApiKey: string | null;
  geminiModel: string;
  supabaseUrl: string | null;
  supabasePublishableKey: string | null;
  supabaseSecretKey: string | null;
  openMeteoBaseUrl: string;
  osrmBaseUrl: string;
  nominatimBaseUrl: string;
  authTokenSecret: string;
  nodeEnv: string;
}

export function loadEnv(): AppEnv {
  const geminiApiKey = isConfiguredValue(process.env.GEMINI_API_KEY)
    ? process.env.GEMINI_API_KEY!.trim()
    : null;
  const supabaseUrl = isConfiguredValue(process.env.SUPABASE_URL)
    ? process.env.SUPABASE_URL!.trim()
    : null;
  const supabasePublishableKey = isConfiguredValue(process.env.SUPABASE_PUBLISHABLE_KEY)
    ? process.env.SUPABASE_PUBLISHABLE_KEY!.trim()
    : null;
  const supabaseSecretKey = isConfiguredValue(process.env.SUPABASE_SECRET_KEY)
    ? process.env.SUPABASE_SECRET_KEY!.trim()
    : null;

  const isProd = process.env.NODE_ENV === 'production';
  return {
    port:
      !isProd || process.env.NGINX_PORT || process.env.DEFAULT_APP_PORT
        ? Number(process.env.DEFAULT_APP_PORT || 3000)
        : Number(process.env.PORT || 3000),
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    geminiApiKey,
    geminiModel: 'gemini-4-hydrogen',
    supabaseUrl,
    supabasePublishableKey,
    supabaseSecretKey,
    openMeteoBaseUrl: (process.env.OPEN_METEO_BASE_URL || 'https://api.open-meteo.com/v1').replace(/\/+$/, ''),
    osrmBaseUrl: (process.env.OSRM_BASE_URL || 'https://router.project-osrm.org').replace(/\/+$/, ''),
    nominatimBaseUrl: (process.env.NOMINATIM_BASE_URL || 'https://nominatim.openstreetmap.org').replace(/\/+$/, ''),
    authTokenSecret: process.env.AUTH_TOKEN_SECRET?.trim() || EPHEMERAL_FALLBACK_SECRET,
    nodeEnv: process.env.NODE_ENV || 'development',
  };
}

export function getSystemConfigStatus(): SystemConfigStatus {
  const env = loadEnv();
  const warnings: string[] = [];

  const supabaseConfigured = Boolean(env.supabaseUrl && (env.supabaseSecretKey || env.supabasePublishableKey));
  if (!supabaseConfigured) {
    warnings.push(
      'Supabase credentials are not configured in server environment variables. Operating in local in-memory simulation store mode; configure SUPABASE_URL and SUPABASE_SECRET_KEY to connect PostgreSQL.'
    );
  }
  if (!env.geminiApiKey) {
    warnings.push(
      'GEMINI_API_KEY is not configured. Optimization and advisory agents will operate with deterministic heuristic fallback until configured.'
    );
  }

  return {
    supabaseConfigured,
    geminiConfigured: Boolean(env.geminiApiKey),
    geminiModel: env.geminiModel,
    openMeteoBaseUrl: env.openMeteoBaseUrl,
    osrmBaseUrl: env.osrmBaseUrl,
    mode: supabaseConfigured ? 'supabase_connected' : 'local_simulation_store',
    missingEnvWarnings: warnings,
  };
}

export function logStartupEnvironmentSummary(): void {
  const status = getSystemConfigStatus();
  // Never print API keys, secrets, or tokens in logs.
  console.log(`[SAHAYA] Mode: ${status.mode}`);
  console.log(`[SAHAYA] Gemini API configured: ${status.geminiConfigured ? 'yes' : 'no (deterministic fallback active)'}`);
  console.log(`[SAHAYA] Supabase configured: ${status.supabaseConfigured ? 'yes' : 'no (local operational store active)'}`);
  console.log(`[SAHAYA] External APIs: Open-Meteo (${status.openMeteoBaseUrl}), OSRM (${status.osrmBaseUrl})`);
}
