import "server-only";
import { cache } from "react";
import { getShop } from "../shop/shop";
import { createClient } from "../supabase/server";
import { ownPrice, type Cycle } from "./plans";

export const getPlans = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("plans").select("*").order("price_monthly");
  if (error) throw new Error(`Could not load the plans: ${error.message}`);
  return data;
});

/** What the shop has now, and what it will have from the next payment. */
export async function getPlanNow() {
  const [{ subscription }, plans] = await Promise.all([getShop(), getPlans()]);
  const find = (id: string) => plans.find((plan) => plan.id === id)!;
  const now = {
    plan: find(subscription.plan.id),
    cycle: subscription.billing_cycle,
    extra: subscription.extra_vehicles,
    own: ownPrice(subscription, subscription.plan.id),
  };
  const nextPlan = subscription.pending_plan_id ?? now.plan.id;
  const next = {
    plan: find(nextPlan),
    cycle: subscription.pending_billing_cycle ?? now.cycle,
    extra: subscription.pending_extra_vehicles ?? now.extra,
    own: ownPrice(subscription, nextPlan),
  };
  const changes = next.plan !== now.plan || next.cycle !== now.cycle || next.extra !== now.extra;
  return { subscription, plans, now, next, changes };
}

/** How many cars and people fit right now. Null means no limit. The database enforces it. */
export const getLimits = cache(async () => {
  const { data, error } = await (await createClient()).rpc("my_limits").single();
  if (error) throw new Error(`Could not load the limits: ${error.message}`);
  return data as { cars: number | null; people: number | null };
});

/** What the shop paid RentaKo, the newest first. Only the owner gets any. */
export async function getPayments() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id, amount, description, paid_at, payment_method")
    .eq("business_id", (await getShop()).id)
    .eq("status", "paid")
    .gt("amount", 0)
    .order("paid_at", { ascending: false })
    .limit(36);
  if (error) throw new Error(`Could not load the payments: ${error.message}`);
  return data;
}

/** The payment that was started and not finished. There is never more than one. */
export const getOpenPayment = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id, checkout_id, amount, description")
    .eq("business_id", (await getShop()).id)
    .eq("status", "unpaid")
    .maybeSingle();
  if (error) throw new Error(`Could not load the open payment: ${error.message}`);
  return data;
});

export type Quote = {
  /** period: pay a month or year. change: pay the rest of this one. later: from the next payment. */
  kind: "period" | "change" | "later";
  pay_now: number;
  starts: string;
  until: string | null;
  from_then: number;
  problem: "too_many_cars" | "too_many_people" | null;
};

/** What a plan would cost this shop now. "next_paid": the next period is paid, so this has to wait. */
export async function getQuote(plan: string, cycle: Cycle, extra: number): Promise<Quote | "next_paid" | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("plan_quote", { want_plan: plan, want_cycle: cycle, want_extra: extra })
    .single();
  if (!error) return data as Quote;
  if (error.message === "next_paid") return "next_paid";
  if (error.message === "bad_plan") return null;
  throw new Error(`Could not work out the price: ${error.message}`);
}
