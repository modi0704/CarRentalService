"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { siteUrl } from "../env";
import { explain } from "../problem";
import { getShop } from "../shop/shop";
import { adminClient } from "../supabase/admin";
import { createClient } from "../supabase/server";
import { getOpenPayment } from "./billing";
import { closeCheckout, createCheckout } from "./paymongo";
import { settle, stop } from "./settle";

// The database works out every amount and decides who may do what.
// These actions bring people to PayMongo and back.

type Result = { problem?: string; done?: string };

const problems: Record<string, string> = {
  not_allowed: "Only the shop owner can change the plan.",
  amount_changed: "The price has changed. Check the new amount, then try again.",
  too_many_cars: "Your cars don't fit in this plan. Add extra cars or archive some first.",
  too_many_people: "Your team doesn't fit in this plan. Remove people first.",
  next_paid: "You already paid for what comes next, so this has to wait.",
  nothing_to_pay: "There is nothing to pay for this now. Open the page again.",
  pay_first: "This has to be paid first. Open the page again.",
  payment_open: "Another payment was started just now. Finish or cancel that one first.",
};
const cantReach = "We can't open the payment page right now. Nothing was charged. Please try again in a minute.";
const paidBefore = "Your last payment came through";
const busy = "Your last payment is still being checked. Please try again in a minute.";
const refresh = () => revalidatePath("/dashboard", "layout");

const wanted = z.object({
  plan: z.string().max(20),
  cycle: z.enum(["monthly", "annual"]),
  extra: z.coerce.number().int().min(0).max(200),
  seen: z.coerce.number().min(0),
});

/** Anything that goes wrong between us and PayMongo is written down, and the owner can try again. */
async function safely<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    console.error("Payment page:", error);
    return "failed" as const;
  }
}

/** Starts paying and brings the owner to PayMongo. */
export async function payForPlan(form: FormData): Promise<Result> {
  const input = wanted.safeParse(Object.fromEntries(form));
  if (!input.success) return { problem: "Something is missing. Open the page again." };
  const { plan, cycle, extra, seen } = input.data;

  const before = await getOpenPayment();
  if (before) {
    const stopped = await safely(() => stop(before));
    if (stopped === "failed") return { problem: cantReach };
    if (stopped === "busy") return { problem: busy };
    if (stopped === "paid") {
      refresh();
      return { done: paidBefore };
    }
  }

  const supabase = await createClient();
  const { data: bill, error } = await supabase
    .rpc("start_payment", { want_plan: plan, want_cycle: cycle, want_extra: extra, seen })
    .single();
  if (error) {
    refresh();
    return { problem: problems[error.message] ?? explain(error) };
  }
  refresh();
  if (!bill.amount) return { done: "Plan changed" };

  const page = await safely(async () => {
    const made = await createCheckout({
      invoice: bill.invoice,
      amount: bill.amount,
      title: bill.description,
      paidUrl: `${siteUrl()}/dashboard/plan/paid?payment=${bill.invoice}`,
      backUrl: `${siteUrl()}/dashboard/plan`,
    });
    const { error } = await adminClient().rpc("attach_checkout", { invoice: bill.invoice, checkout: made.id });
    if (!error) return made;
    await closeCheckout(made.id); // someone started another payment in the meantime
    throw new Error(`Could not keep the payment page: ${error.message}`);
  });
  if (page === "failed") {
    await safely(() => stop({ id: bill.invoice, checkout_id: null }));
    return { problem: cantReach };
  }
  redirect(page.url);
}

/** For a smaller plan, fewer extra cars or another cycle. Nothing to pay now. */
export async function changePlanLater(form: FormData): Promise<Result> {
  const input = wanted.omit({ seen: true }).safeParse(Object.fromEntries(form));
  if (!input.success) return { problem: "Something is missing. Open the page again." };
  const { plan, cycle, extra } = input.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("change_plan_later", { want_plan: plan, want_cycle: cycle, want_extra: extra });
  refresh();
  if (error) return { problem: problems[error.message] ?? explain(error) };
  return { done: "Change saved" };
}

/** Back to the payment page that is still open. */
export async function continuePayment(): Promise<Result> {
  const open = await getOpenPayment();
  if (!open) {
    refresh();
    return { problem: "This payment isn't open anymore." };
  }
  const now = await safely(async () => (open.checkout_id ? settle(open.checkout_id) : ({ is: "gone" } as const)));
  if (now === "failed") return { problem: cantReach };
  if (now.is === "open" && now.url) redirect(now.url);
  refresh();
  if (now.is === "paid") return { done: paidBefore };
  await safely(() => stop(open));
  return { problem: "This payment page is closed. Choose your plan again." };
}

export async function cancelPayment(): Promise<Result> {
  const open = await getOpenPayment();
  if (!open) return refresh(), {};
  const stopped = await safely(() => stop(open));
  refresh();
  if (stopped === "failed") return { problem: "We can't cancel it right now. Please try again in a minute." };
  if (stopped === "busy") return { problem: busy };
  return { done: stopped === "paid" ? paidBefore : "Payment cancelled" };
}

/** For the page people come back to after paying. PayMongo's own answer counts, not the visit. */
export async function checkPayment(id: string): Promise<"paid" | "waiting" | "none"> {
  const shop = await getShop();
  if (!shop.isOwner || !z.uuid().safeParse(id).success) return "none";
  const supabase = await createClient();
  const look = () =>
    supabase.from("invoices").select("status, checkout_id").eq("id", id).eq("business_id", shop.id).maybeSingle();
  const { data: bill } = await look();
  if (!bill || bill.status === "void") return "none";
  if (bill.status === "unpaid" && bill.checkout_id) {
    await safely(() => settle(bill.checkout_id!));
    if ((await look()).data?.status !== "paid") return "waiting";
  }
  refresh();
  return "paid";
}
