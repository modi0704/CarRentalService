import "server-only";
import { cache } from "react";
import { explain } from "./problem";
import { publicClient } from "./supabase/public";

/** How to reach RentaKo itself. The RentaKo admin fills it in. A page never fails because of it. */
export const getContact = cache(async () => {
  const { data, error } = await (await publicClient()).rpc("rentako_contact").maybeSingle();
  if (error) explain(error);
  return data as Record<"messenger_url" | "email" | "company" | "address", string | null> | null;
});
