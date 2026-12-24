import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getUser } from "../auth/user";
import { supabaseUrl } from "../env";
import { createClient } from "../supabase/server";

/** The logged-in person's shop. New owners are sent to set one up. */
export const getShop = cache(async () => {
  const user = await getUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select(
      `role, shop:businesses!inner(*,
        subscription:subscriptions!inner(status, trial_ends_at,
          plan:plans!subscriptions_plan_id_fkey!inner(name, max_admin_users)))`,
    )
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Could not load the shop: ${error.message}`);
  if (!data) redirect("/welcome");
  return { ...data.shop, isOwner: data.role === "owner" };
});

export type Shop = Awaited<ReturnType<typeof getShop>>;

export const pictureUrl = (path: string | null) =>
  path && `${supabaseUrl()}/storage/v1/object/public/shop-assets/${path}`;
