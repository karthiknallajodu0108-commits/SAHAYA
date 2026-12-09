import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let browserSupabase: SupabaseClient | null = null;

function isRealValue(val: string | undefined): boolean {
  if (!val) return false;
  const t = val.trim();
  if (!t || t.startsWith('your_') || t.includes('your-project-ref')) return false;
  return true;
}

/**
 * Browser Supabase client using ONLY the publishable key (never secret keys).
 * Returns null if VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY are placeholders.
 */
export function getBrowserSupabase(): SupabaseClient | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!isRealValue(url) || !isRealValue(key)) {
    return null;
  }
  if (!browserSupabase) {
    browserSupabase = createClient(url!.trim(), key!.trim());
  }
  return browserSupabase;
}
