import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getUser, isSuperAdmin } from "../auth/user";
import type { Features } from "../billing/plans";
import { publicUrl } from "../supabase/files";
import { createClient } from "../supabase/server";

/** Also a closed one. Only for the page about that, and for downloading the data. */
export const getShopEvenClosed = cache(async () => {
  const user = await getUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select(
      `role, shop:businesses!inner(*,
        subscription:subscriptions!inner(status, trial_ends_at, current_period_end, grace_ends_at, next_period_paid,
          closed_at, billing_cycle, extra_vehicles, locked_plan_id, locked_price_monthly, lock_reason,
          pending_plan_id, pending_billing_cycle, pending_extra_vehicles,
          plan:plans!subscriptions_plan_id_fkey!inner(id, name, max_admin_users, vehicle_limit, features)))`,
    )
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not load the shop: ${error.message}`);
  if (!data) redirect((await isSuperAdmin()) ? "/admin" : "/welcome");
  return {
    ...data.shop,
    isOwner: data.role === "owner",
    /** What comes with its plan. The database has the last word. */
    has: data.shop.subscription.plan.features as Features,
    /** Locked and cancelled shops can only look. */
    canChange: !["locked", "cancelled"].includes(data.shop.subscription.status),
  };
});

/** The logged-in person's shop. New owners are sent to set one up. */
export const getShop = cache(async () => {
  const shop = await getShopEvenClosed();
  if (shop.subscription.closed_at) redirect("/welcome/closed");
  return shop;
});

export type Shop = Awaited<ReturnType<typeof getShop>>;

export const pictureUrl = (path: string | null) => path && publicUrl("shop-assets", path);
