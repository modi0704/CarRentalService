import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { getUser, isSuperAdmin } from "../auth/user";
import { ownPrice, planPrice, type Cycle, type Plan } from "../billing/plans";
import type { Quote } from "../billing/billing";
import { createClient } from "../supabase/server";
import type { Database } from "../supabase/types";

// For the RentaKo owner. The database refuses all of this to everyone else.

type Functions = Database["public"]["Functions"];
/** The generated types don't know which columns can be empty. */
type CanBeEmpty<Row, Key extends keyof Row> = Omit<Row, Key> & { [K in Key]: Row[K] | null };

export type AdminShop = CanBeEmpty<
  Functions["admin_shops"]["Returns"][number],
  | "city"
  | "messenger_url"
  | "owner_name"
  | "owner_email"
  | "last_used"
  | "car_limit"
  | "lock_reason"
  | "pending_plan_id"
  | "pending_billing_cycle"
  | "pending_extra_vehicles"
  | "trial_ends_at"
  | "current_period_end"
  | "grace_ends_at"
  | "closed_at"
  | "locked_plan_id"
  | "locked_price_monthly"
>;
export type Bill = CanBeEmpty<
  Functions["admin_invoices"]["Returns"][number],
  "paid_at" | "payment_method" | "external_ref" | "checkout_id"
>;

/** Everyone else sees "Page not found". The admin has to give the code from their phone first. */
export const requireAdmin = cache(async () => {
  const user = await getUser();
  if (!(await isSuperAdmin())) notFound();
  if (!user.gaveCode) redirect("/login/code");
  return user;
});

/** How many shops of each status, and what the paid ones bring in each month. */
export async function getTotals() {
  await requireAdmin();
  const { data, error } = await (await createClient()).rpc("admin_totals");
  if (error) throw new Error(`Could not count the shops: ${error.message}`);
  return {
    counts: Object.fromEntries(data.map((row) => [row.status, row.shops])) as Partial<Record<AdminShop["status"], number>>,
    monthly: data.reduce((sum, row) => sum + row.monthly, 0),
  };
}

/** The first so many shops of one status, or of all, with every typed word in them. */
export async function findShops(show: AdminShop["status"] | undefined, typed: string, amount: number) {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_shops", { show, typed }).limit(amount + 1);
  if (error) throw new Error(`Could not load the shops: ${error.message}`);
  return { shops: data.slice(0, amount) as AdminShop[], more: data.length > amount };
}

export const getAnyShop = cache(async (id: string) => {
  await requireAdmin();
  if (!z.uuid().safeParse(id).success) notFound();
  const { data, error } = await (await createClient()).rpc("admin_shops", { shop: id }).maybeSingle();
  if (error) throw new Error(`Could not load the shop: ${error.message}`);
  return (data as AdminShop | null) ?? notFound();
});

/** What the shop paid, and the one bill that isn't paid yet. */
export const getBills = cache(async (shop: string) => {
  const { data, error } = await (await createClient()).rpc("admin_invoices", { shop });
  if (error) throw new Error(`Could not load the payments: ${error.message}`);
  const bills = data as Bill[];
  return { open: bills.find((bill) => bill.status === "unpaid"), paid: bills.filter((bill) => bill.status === "paid") };
});

export async function getHistory(shop: string) {
  const { data, error } = await (await createClient()).rpc("admin_history", { shop });
  if (error) throw new Error(`Could not load the history: ${error.message}`);
  return data;
}

/** The plan the shop pays for now, and what it costs. */
export function planOf(shop: AdminShop, plans: Plan[]) {
  const plan = plans.find((one) => one.id === shop.plan_id)!;
  return { plan, price: planPrice(plan, shop.billing_cycle, shop.extra_vehicles, ownPrice(shop, plan.id)) };
}

/** What a plan would cost this shop now. Null: it can't be chosen now. */
export async function getShopQuote(shop: string, plan: string, cycle: Cycle, extra: number) {
  const { data, error } = await (await createClient())
    .rpc("admin_quote", { shop, want_plan: plan, want_cycle: cycle, want_extra: extra })
    .single();
  if (!error) return data as Quote;
  if (["next_paid", "bad_plan", "locked_by_rentako"].includes(error.message)) return null;
  throw new Error(`Could not work out the price: ${error.message}`);
}
