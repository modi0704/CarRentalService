import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseSecretKey, supabaseUrl } from "../env";
import type { Database } from "./types";

/**
 * Skips all access rules. Only for what our server checked itself: payments (src/lib/billing/settle.ts),
 * a new reservation (src/lib/booking/actions.ts) and the daily clean-up (src/lib/clean-up.ts).
 */
export const adminClient = () =>
  createClient<Database>(supabaseUrl(), supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
