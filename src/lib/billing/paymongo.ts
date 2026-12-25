import "server-only";
import { z } from "zod";
import { payMongo } from "../env";

const answer = z.object({
  data: z.object({
    id: z.string().startsWith("cs_"),
    attributes: z.object({
      checkout_url: z.url().nullish(),
      status: z.string().nullish(),
      payments: z
        .array(
          z.object({
            id: z.string(),
            attributes: z.object({
              amount: z.number(),
              currency: z.string().nullish(),
              status: z.string(),
              source: z.object({ type: z.string().nullish() }).nullish(),
            }),
          }),
        )
        .nullish(),
    }),
  }),
});

/** Null when PayMongo doesn't know the page. Refused: it answered, but said no. */
async function call(path: string, send?: { body?: object; once?: string }) {
  const { url, key } = payMongo();
  const response = await fetch(url + path, {
    method: send ? "POST" : "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}`,
      Accept: "application/json",
      ...(send?.body && { "Content-Type": "application/json" }),
      ...(send?.once && { "Idempotency-Key": send.once }),
    },
    body: send?.body && JSON.stringify(send.body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 404) return null;
  if (response.status === 400 && !send?.body) return "refused" as const;
  if (!response.ok) throw new Error(`PayMongo ${response.status}: ${(await response.text()).slice(0, 500)}`);

  const { id, attributes } = answer.parse(await response.json()).data;
  const paid = attributes.payments?.find((one) => one.attributes.status === "paid");
  return {
    id,
    url: attributes.checkout_url ?? null,
    open: attributes.status !== "expired",
    paid: paid && {
      id: paid.id,
      amount: paid.attributes.amount / 100, // PayMongo counts in centavos
      how: paid.attributes.source?.type ?? "other",
    },
  };
}

/** Makes a page at PayMongo where the shop pays with GCash, Maya or a card. */
export async function createCheckout(bill: { invoice: string; amount: number; title: string; paidUrl: string; backUrl: string }) {
  const page = await call("/v2/checkout_sessions", {
    once: bill.invoice,
    body: {
      data: {
        attributes: {
          line_items: [
            { name: `RentaKo: ${bill.title}`, amount: Math.round(bill.amount * 100), currency: "PHP", quantity: 1 },
          ],
          payment_method_types: payMongo().methods,
          description: `RentaKo: ${bill.title}`,
          reference_number: bill.invoice,
          success_url: bill.paidUrl,
          cancel_url: bill.backUrl,
        },
      },
    },
  });
  if (!page || page === "refused" || !page.url) throw new Error("PayMongo gave no payment page");
  return { id: page.id, url: page.url };
}

export async function getCheckout(id: string) {
  const page = await call(`/v1/checkout_sessions/${id}`);
  if (page === "refused") throw new Error(`PayMongo refused to show ${id}`);
  return page;
}

/** After this nobody can pay there. "refused": it was just paid, or it's being paid right now. */
export const closeCheckout = (id: string) => call(`/v1/checkout_sessions/${id}/expire`, {});
