import { createHash, timingSafeEqual } from "node:crypto";
import { cleanUp } from "@/lib/clean-up";
import { cronSecret } from "@/lib/env";

const same = (a: string, b: string) => {
  const [one, two] = [a, b].map((text) => createHash("sha256").update(text).digest());
  return timingSafeEqual(one, two);
};

/** Our host calls this every night (vercel.json) and shows CRON_SECRET to prove it. */
export async function GET(request: Request) {
  if (!same(request.headers.get("authorization") ?? "", `Bearer ${cronSecret()}`))
    return new Response("Not allowed", { status: 401 });
  try {
    const done = await cleanUp();
    console.log("Daily clean-up:", done);
    return Response.json(done);
  } catch (error) {
    console.error(error);
    return new Response("Failed", { status: 500 });
  }
}
