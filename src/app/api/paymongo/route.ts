import { checkoutsIn, isFromPayMongo } from "@/lib/billing/signature";
import { settle } from "@/lib/billing/settle";
import { payMongoWebhookSecret } from "@/lib/env";

/** PayMongo tells us here that something was paid. When we answer with an error, it tries again later. */
export async function POST(request: Request) {
  const body = await request.text();
  if (!isFromPayMongo(request.headers.get("paymongo-signature"), body, payMongoWebhookSecret()))
    return new Response("Wrong signature", { status: 401 });
  try {
    for (const checkout of checkoutsIn(body)) await settle(checkout);
  } catch (error) {
    console.error("PayMongo message failed:", error);
    return new Response("Try again later", { status: 500 });
  }
  return new Response("OK");
}
