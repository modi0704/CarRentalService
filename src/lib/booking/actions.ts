"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fromManila } from "../date";
import { cookieOptions } from "../env";
import { fieldErrors, text, typedIn, type FormState } from "../form";
import { formatPeso } from "../money";
import { pictureType } from "../picture-type";
import { explain } from "../problem";
import { adminClient } from "../supabase/admin";
import { publicClient } from "../supabase/public";
import { scrambledConnection } from "../visitor";
import { bookingCookie } from "./cookie";
import { bookingSchema, findSchema } from "./schemas";
import { getShopCars, getShopPage } from "./shop";
import { parseTrip, priceKey, quote } from "./trip";

type Result = {
  done?: boolean;
  errors?: Record<string, string>;
  problem?: string;
  /** This car can't be reserved anymore, so other cars are offered. */
  gone?: boolean;
  /** Only the shop can still help, so its Messenger is offered. */
  ask?: boolean;
};

const reasons: Record<string, Result> = {
  car_taken: { gone: true, problem: "Someone just booked this car for these dates." },
  car_gone: { gone: true, problem: "This car can't be booked anymore." },
  shop_closed: { problem: "This shop isn't taking online bookings right now." },
  too_soon: { problem: "Pickup is less than 2 hours away. Choose a later time or message the shop." },
  bad_dates: { problem: "Choose your pickup and return dates again." },
  phone_has_booking: {
    errors: { phone: "This number already has a booking waiting for payment. You can only have one at a time." },
  },
  too_many_unpaid: {
    ask: true,
    problem: "There are already 3 unpaid bookings from your internet connection. Pay one first, or message the shop.",
  },
  too_many_today: { ask: true, problem: "Too many bookings in one day. Try again tomorrow, or message the shop." },
};

/** The database checks everything again. This only prepares the data and explains a refusal. */
export async function reserveCar(form: FormData): Promise<Result> {
  const input = bookingSchema.safeParse(typedIn(form, Object.keys(bookingSchema.shape)));
  if (!input.success) return { errors: fieldErrors(input.error) };
  const { destination, name, phone, contact } = input.data;

  const trip = parseTrip({ get: (key) => text(form, key) }, new Date());
  if (!trip) return reasons.bad_dates;

  const file = form.get("id_photo");
  const photo = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array();
  if (pictureType(photo) !== "jpg") return { errors: { id_photo: "Add a photo of your ID." } };

  const slug = text(form, "slug");
  const id = text(form, "car");
  const [shop, cars] = await Promise.all([getShopPage(slug), getShopCars(slug)]);
  const car = cars.find((one) => one.id === id);
  const price = car && quote(car, shop, trip);
  if (price && priceKey(price) !== text(form, "price")) {
    refresh();
    return { problem: `The price changed. The total is now ${formatPeso(price.total)}. Check it, then reserve again.` };
  }

  // With our own key, so nobody can go around the limits by making up a connection.
  const { data, error } = await adminClient().rpc("reserve_car", {
    shop_slug: slug,
    car: id,
    pickup: fromManila(trip.pickup).toISOString(),
    return_time: fromManila(trip.back).toISOString(),
    drive: trip.drive,
    trip: trip.scope,
    going_to: destination,
    renter_name: name,
    renter_phone: phone,
    renter_contact: contact ?? undefined,
    connection: await scrambledConnection(),
  });
  if (error) {
    refresh(); // shows the newest dates and prices
    return reasons[error.message] ?? { problem: explain(error) };
  }

  const [made] = data;
  const supabase = await publicClient();
  const upload = await supabase.storage.from("renter-ids").upload(made.id_photo, photo, { contentType: "image/jpeg" });
  if (upload.error) {
    const undo = await supabase.rpc("undo_reservation", { id_photo: made.id_photo });
    if (undo.error) explain(undo.error);
    explain(upload.error);
    return { problem: "Your ID photo didn't upload, so the car isn't reserved yet. Please try again." };
  }

  await remember(slug, made.key);
  return { done: true };
}

/** Keeps the booking open on this phone, only on this shop's pages. */
async function remember(slug: string, key: string) {
  (await cookies()).set(bookingCookie.name, key, { ...cookieOptions, path: `/${slug}`, maxAge: 180 * 86_400 });
}

/** Opens a booking with its number and the mobile number it was made with. */
export async function openBooking(_: FormState, form: FormData): Promise<FormState> {
  const typed = typedIn(form, Object.keys(findSchema.shape));
  const input = findSchema.safeParse(typed);
  if (!input.success) return { typed, errors: fieldErrors(input.error) };

  const slug = text(form, "slug");
  const supabase = await publicClient();
  const { data: key, error } = await supabase.rpc("open_booking", {
    shop_slug: slug,
    booking_code: input.data.code,
    renter_phone: input.data.phone,
  });
  if (error?.message === "too_many_tries")
    return { typed, problem: "Too many wrong tries. Wait an hour, or message the shop." };
  if (error) return { typed, problem: explain(error) };
  if (!key)
    return { typed, problem: "We can't find this booking. Check the number, and use the mobile number you booked with." };
  await remember(slug, key);
  redirect(`/${slug}/booking`);
}

const myKey = async () => bookingCookie.read((await cookies()).get(bookingCookie.name)?.value) ?? "";
const changed = "Your booking has changed. Check it above.";

/** The receipt only counts once the file has really arrived. Until then the time to pay goes on. */
export async function sendReceipt(form: FormData): Promise<Result> {
  const how = z.enum(["gcash", "maya", "bank"]).safeParse(form.get("how"));
  const file = form.get("receipt");
  const photo = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array();
  if (!how.success || pictureType(photo) !== "jpg") return { problem: "Choose a picture of your receipt." };

  const key = await myKey();
  const supabase = await publicClient();
  const refused = (error: { message: string }): Result => {
    if (error.message === "time_ran_out" || error.message === "already_done") {
      refresh();
      return { problem: changed };
    }
    return { problem: explain(error) };
  };

  const start = await supabase.rpc("start_receipt", { key, how: how.data });
  if (start.error) return refused(start.error);
  const upload = await supabase.storage.from("receipts").upload(start.data, photo, { contentType: "image/jpeg" });
  if (upload.error) {
    explain(upload.error);
    return { problem: "Your receipt didn't upload. Please try again." };
  }
  const finish = await supabase.rpc("finish_receipt", { key });
  if (finish.error) return refused(finish.error);
  refresh();
  return { done: true };
}

export async function cancelMyBooking(): Promise<FormState> {
  const supabase = await publicClient();
  const { error } = await supabase.rpc("cancel_my_booking", { key: await myKey() });
  if (error?.message === "too_late")
    return { problem: "It's past your pickup time, so you can't cancel here anymore. Please talk to the shop." };
  if (error && error.message !== "already_done") return { problem: explain(error) };
  refresh();
  return {};
}
