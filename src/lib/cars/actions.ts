"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fieldErrors, text, typedIn, type FormState } from "../form";
import { explain } from "../problem";
import { getShop } from "../shop/shop";
import { removePictures, uploadPicture } from "../supabase/files";
import { createClient } from "../supabase/server";
import type { Database } from "../supabase/types";
import { findModel } from "./models";
import { carSchema, maxPhotos } from "./schemas";

// The database decides who may do what. These actions only explain a refusal.

type Changes = Database["public"]["Tables"]["vehicles"]["Update"];
type Result = { problem: string } | undefined;

const cantChange = "Your shop is locked, so cars can't be changed right now.";
const samePlate = "You already have a car with this plate.";
const refresh = () => revalidatePath("/dashboard", "layout");

async function change(id: string, changes: Changes) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("vehicles").update(changes).eq("id", id).select("id");
  if (!error && data.length) refresh();
  return { error, refused: !error && !data.length };
}

export async function saveCar(_: FormState, form: FormData): Promise<FormState> {
  const typed = typedIn(form, Object.keys(carSchema.shape));
  const input = carSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  // Not on the form: the deposit while the shop asks for none, and the branch while there
  // are none. What the car had stays.
  const { security_deposit, branch_id, ...rest } = input.data;
  const car = {
    ...rest,
    ...(form.has("security_deposit") && { security_deposit }),
    ...(form.has("branch_id") && { branch_id }),
  };

  const id = text(form, "id");
  let added = "";
  let failed;
  if (id) {
    const { error, refused } = await change(id, car);
    if (refused) return { typed, problem: cantChange };
    failed = error;
  } else {
    const shop = await getShop();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("vehicles")
      .insert({ ...car, business_id: shop.id, sample_picture: findModel(text(form, "sample"))?.id })
      .select("id")
      .single();
    failed = error;
    added = data?.id ?? "";
  }

  if (failed) {
    if (failed.message.includes("vehicles_plate")) return { typed, errors: { plate_number: samePlate } };
    if (failed.message.includes("branch_id")) return { typed, errors: { branch_id: "This branch was removed. Choose another one." } };
    if (failed.message === "car_limit")
      return { typed, problem: "You've used all the cars in your plan. Archive a car you don't use, then try again." };
    if (failed.message.includes("row-level security")) return { typed, problem: cantChange };
    return { typed, problem: explain(failed) };
  }
  if (!added) return { savedAt: Date.now() };
  refresh();
  redirect(`/dashboard/cars/${added}?added`);
}

export async function archiveCar(form: FormData): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("archive_car", { car: text(form, "id") });
  if (!error) return refresh();
  if (error.message === "not_allowed") return { problem: cantChange };
  if (error.message === "car_has_bookings")
    return { problem: "This car has a booking that isn't finished. Finish or cancel the booking first." };
  return { problem: explain(error) };
}

export async function bringBackCar(form: FormData): Promise<Result> {
  const { error, refused } = await change(text(form, "id"), { archived_at: null });
  if (refused) return { problem: cantChange };
  if (error?.message === "car_limit") redirect("/dashboard/cars/limit");
  if (error?.message.includes("vehicles_plate")) return { problem: `${samePlate} Change or archive that one first.` };
  if (error) return { problem: explain(error) };
}

export async function addPhoto(car: string, form: FormData): Promise<Result> {
  const id = z.uuid().parse(car);
  const file = form.get("file");
  const small = form.get("small");
  if (!(file instanceof File && small instanceof File)) return { problem: "Choose a picture." };

  const shop = await getShop();
  if (!shop.canChange) return { problem: cantChange };
  const upload = await uploadPicture("vehicle-photos", shop.id, id, file, small);
  if ("problem" in upload) return upload;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_car_photo", { car: id, photo: upload.path });
  if (data?.length) return refresh();
  await removePictures("vehicle-photos", [upload.path]); // nobody uses it
  if (!error) return { problem: cantChange };
  return { problem: error.message.includes("car_photo_count") ? `A car can have ${maxPhotos} photos.` : explain(error) };
}

export async function removePhoto(car: string, photo: string): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("remove_car_photo", { car, photo });
  if (error) return { problem: explain(error) };
  // Only a photo that really was on this car. Its file may go too.
  if (data.length) await removePictures("vehicle-photos", [photo]);
  refresh();
}

export async function makeMainPhoto(car: string, photo: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("make_main_car_photo", { car, photo });
  if (error) return { problem: explain(error) };
  refresh();
}

/** Removes the shop's own photos, so the sample picture shows again. */
export async function removeAllPhotos(form: FormData) {
  const id = text(form, "id");
  const supabase = await createClient();
  const { data: car } = await supabase.from("vehicles").select("photo_paths").eq("id", id).single();
  if (!car) return;
  const { error, refused } = await change(id, { photo_paths: [] });
  if (error) throw new Error(explain(error));
  if (!refused) await removePictures("vehicle-photos", car.photo_paths);
}

export async function chooseSample(car: string, sample: string): Promise<Result> {
  const { error, refused } = await change(car, { sample_picture: findModel(sample)?.id ?? null });
  if (refused) return { problem: cantChange };
  if (error) return { problem: explain(error) };
}
