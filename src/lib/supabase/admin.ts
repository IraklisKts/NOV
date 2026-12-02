import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import { supabaseUrl } from "./env";

/**
 * Service-role client. BYPASSES RLS.
 *
 * Only for the audited admin operations listed in docs/04-roles-permissions.md §4
 * (e.g. inviting users through the Auth Admin API). Callers MUST check the
 * caller's permission first. ESLint restricts which files may import this.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured on the server.");
  }
  return createSupabaseClient<Database>(supabaseUrl(), key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
