import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { getLimits } from "../billing/billing";
import { getShop } from "../shop/shop";
import { publicUrl, smallCopy } from "../supabase/files";
import { createClient } from "../supabase/server";
import type { Database } from "../supabase/types";

type Row = Database["public"]["Tables"]["vehicles"]["Row"] & { branch: { id: string; name: string } | null };

const withPhotos = (car: Row) => ({
  ...car,
  photos: car.photo_paths.map((path) => ({
    path,
    url: publicUrl("vehicle-photos", path),
    small: publicUrl("vehicle-photos", smallCopy(path)),
  })),
});
export type Car = ReturnType<typeof withPhotos>;

/** All cars of the shop, the archived ones too. */
export const getCars = cache(async () => {
  const shop = await getShop();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicles")
    .select("*, branch:branches(id, name)")
    .eq("business_id", shop.id)
    .order("name_model")
    .order("created_at");
  if (error) throw new Error(`Could not load the cars: ${error.message}`);
  return data.map(withPhotos);
});

export async function getCar(id: string) {
  const car = z.uuid().safeParse(id).success && (await getCars()).find((one) => one.id === id);
  return car || notFound();
}

/** Cars used and allowed. Everything that isn't archived counts. */
export async function getCarUse() {
  const [{ cars: limit }, cars] = await Promise.all([getLimits(), getCars()]);
  const used = cars.filter((car) => !car.archived_at).length;
  return { used, limit, full: limit !== null && used >= limit };
}
