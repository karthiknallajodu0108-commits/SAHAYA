import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { loadEnv } from '../utils/env.ts';

let adminClient: SupabaseClient | null = null;
let authClient: SupabaseClient | null = null;

/**
 * Returns a server-only Supabase admin client authenticated with SUPABASE_SECRET_KEY.
 * Never expose this client or key to the browser.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const env = loadEnv();
  if (!env.supabaseUrl || !env.supabaseSecretKey) {
    return null;
  }
  if (!adminClient) {
    adminClient = createClient(env.supabaseUrl, env.supabaseSecretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return adminClient;
}

/**
 * Returns a Supabase client using the publishable key for verifying user JWTs or auth operations.
 */
export function getSupabaseAuthClient(): SupabaseClient | null {
  const env = loadEnv();
  const key = env.supabasePublishableKey || env.supabaseSecretKey;
  if (!env.supabaseUrl || !key) {
    return null;
  }
  if (!authClient) {
    authClient = createClient(env.supabaseUrl, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return authClient;
}
