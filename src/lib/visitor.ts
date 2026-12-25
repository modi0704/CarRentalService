import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { addressIn, connectionOf } from "./connection";
import { supabaseSecretKey } from "./env";

export const visitorAddress = async () => addressIn((await headers()).get("x-forwarded-for"));

/** The same connection always gives the same text, but nobody can read the address from it. */
export async function scrambledConnection() {
  const address = await visitorAddress();
  if (!address) return undefined;
  return createHmac("sha256", supabaseSecretKey()).update(connectionOf(address)).digest("base64url").slice(0, 24);
}
