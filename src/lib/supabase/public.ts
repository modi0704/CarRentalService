import "server-only";
import { createClient } from "@supabase/supabase-js";
import { io } from "next/cache";
import { supabaseKey, supabaseUrl } from "../env";
import type { Database } from "./types";

/** Acts as a visitor without an account, also when a shop owner looks at their own booking page. */
export async function publicClient() {
  await io(); // always what is true right now, never saved from an earlier visit
  return createClient<Database>(supabaseUrl(), supabaseKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
