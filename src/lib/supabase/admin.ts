import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseSecretKey, supabaseUrl } from "../env";
import type { Database } from "./types";

/** Skips all access rules. Only src/lib/billing uses it, after asking PayMongo. */
export const adminClient = () =>
  createClient<Database>(supabaseUrl(), supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
