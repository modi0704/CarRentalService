import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { cookieOptions, supabaseKey, supabaseUrl } from "../env";
import type { Database } from "./types";

/** Acts as the person who is logged in, so Row Level Security applies. */
export async function createClient() {
  const store = await cookies();
  await io(); // logins are checked against the clock, so never ahead of a real visit
  return createServerClient<Database>(supabaseUrl(), supabaseKey(), {
    cookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Pages can't set cookies. proxy.ts already refreshed them.
        }
      },
    },
  });
}
