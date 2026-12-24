import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "../supabase/server";

/** The logged-in person. Sends everyone else to the login page. */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) redirect("/login");
  const { sub, email = "", user_metadata } = data.claims;
  return { id: sub, email, name: String(user_metadata?.full_name ?? "") };
});
