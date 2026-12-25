import "server-only";
import { adminClient } from "../supabase/admin";
import { closeCheckout, getCheckout } from "./paymongo";

type Page = NonNullable<Awaited<ReturnType<typeof getCheckout>>>;

/** Writes down a payment and carries out what was bought. Twice does no harm. */
async function record(page: Page) {
  const { error } = await adminClient().rpc("settle_invoice", {
    checkout: page.id,
    payment: page.paid!.id,
    how: page.paid!.how,
    paid: page.paid!.amount,
  });
  if (!error) return;
  // These need a person: money came in that doesn't match a bill.
  if (["not_found", "invoice_void", "wrong_amount", "paid_twice"].includes(error.message))
    return console.error(`PAYMENT TO CHECK BY HAND: ${error.message}`, page.id, page.paid!.id, page.paid!.amount);
  throw new Error(`Could not record the payment ${page.id}: ${error.message}`);
}

/**
 * Asks PayMongo itself whether a page was paid. Never trusts what a browser or a message says.
 * "gone": nobody can pay there anymore.
 */
export async function settle(checkout: string) {
  const page = await getCheckout(checkout);
  if (page?.paid) {
    await record(page);
    return { is: "paid" } as const;
  }
  return page?.open ? ({ is: "open", url: page.url } as const) : ({ is: "gone" } as const);
}

/** After this nobody can pay there. "busy": the money is on its way, so it can't be closed. */
export async function closePage(checkout: string) {
  const closed = await closeCheckout(checkout);
  if (closed === "refused" || closed?.paid) {
    const now = await settle(checkout);
    if (now.is === "paid") return "paid";
    if (now.is === "open") return "busy";
  }
  return "closed";
}

/** Stops a payment that wasn't finished. */
export async function stop(invoice: { id: string; checkout_id: string | null }) {
  if (invoice.checkout_id) {
    const page = await closePage(invoice.checkout_id);
    if (page !== "closed") return page;
  }
  const { error } = await adminClient().rpc("void_invoice", {
    invoice: invoice.id,
    ...(invoice.checkout_id && { checkout: invoice.checkout_id }),
  });
  if (error) throw new Error(`Could not cancel the bill ${invoice.id}: ${error.message}`);
  return "stopped";
}

/** Anything that goes wrong between us and PayMongo is written down, and people can try again. */
export async function safely<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    console.error("Payment page:", error);
    return "failed" as const;
  }
}
