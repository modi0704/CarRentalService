import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createClient } from "../supabase/server";
import { getShop } from "./shop";

/** Empty on a plan without branches: the database hides them then. */
export const getBranches = cache(async () => {
  const [shop, supabase] = await Promise.all([getShop(), createClient()]);
  const { data, error } = await supabase.from("branches").select("id, name, address").eq("business_id", shop.id).order("name");
  if (error) throw new Error(`Could not load the branches: ${error.message}`);
  return data;
});
export type Branch = Awaited<ReturnType<typeof getBranches>>[number];

export const getBranch = async (id: string) => (await getBranches()).find((one) => one.id === id) ?? notFound();
