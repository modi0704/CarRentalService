import "server-only";
import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cookieOptions, supabaseSecretKey, supabaseUrl } from "../env";
import { visitorAddress } from "../visitor";

/**
 * Only for logging in and accounts. The login service limits how often one address may try.
 * Without the visitor's own address it would only see our server, and one person guessing
 * passwords would lock out everybody. It only believes us when we use the secret key, so
 * this gives nothing but the login part: data must never be read with that key.
 */
export const loginWith = (list: CookieMethodsServer, address: string | null) =>
  createServerClient(supabaseUrl(), supabaseSecretKey(), {
    cookieOptions,
    cookies: list,
    global: { headers: address ? { "Sb-Forwarded-For": address } : {} },
  }).auth;

/** For actions: keeps the login in this browser's cookies. */
export async function loginClient() {
  const store = await cookies();
  return loginWith(
    {
      getAll: () => store.getAll(),
      setAll: (all) => all.forEach(({ name, value, options }) => store.set(name, value, options)),
    },
    await visitorAddress(),
  );
}
