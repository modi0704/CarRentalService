import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "../supabase/server";

/** The logged-in person. Sends everyone else to the login page. */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) redirect("/login");
  const { sub, email = "", user_metadata, aal } = data.claims;
  return {
    id: sub,
    email,
    name: String(user_metadata?.full_name ?? ""),
    /** This login gave the password and the code from the phone. */
    gaveCode: aal === "aal2",
  };
});

/** The RentaKo owner, who looks after all shops. The database checks it again for everything they do. */
export const isSuperAdmin = cache(async () => {
  const { data, error } = await (await createClient()).rpc("is_super_admin");
  if (error) throw new Error(`Could not check the account: ${error.message}`);
  return data;
});
