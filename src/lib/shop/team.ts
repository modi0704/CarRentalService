import "server-only";
import { cache } from "react";
import { createClient } from "../supabase/server";

export const getTeam = cache(async () => {
  const { data, error } = await (await createClient()).rpc("my_team");
  if (error) throw new Error(`Could not load the team: ${error.message}`);
  return data;
});

/** Waiting invites. Only the owner gets any. */
export async function getInvites() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("invites").select("id, email").order("created_at");
  if (error) throw new Error(`Could not load the invites: ${error.message}`);
  return data;
}
