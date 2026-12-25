import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * PayMongo signs what it sends: "t=<time>,te=<test signature>,li=<live signature>".
 * Proves that a message is really from PayMongo and wasn't changed on the way.
 */
export function isFromPayMongo(header: string | null, body: string, secret: string) {
  const parts = new Map((header ?? "").split(",").map((part) => part.trim().split("=", 2) as [string, string]));
  const time = parts.get("t");
  if (!time) return false;
  const real = createHmac("sha256", secret).update(`${time}.${body}`).digest();
  return ["te", "li"].some((kind) => {
    const given = Buffer.from(parts.get(kind) ?? "", "hex");
    return given.length === real.length && timingSafeEqual(given, real);
  });
}

/** Every payment page named in a message. What the message says about it isn't used. */
export const checkoutsIn = (body: string) => [...new Set(body.match(/(?<=")cs_[A-Za-z0-9_]+(?=")/g))];
