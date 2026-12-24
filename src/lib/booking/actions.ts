"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { fromManila } from "../date";
import { cookieOptions } from "../env";
import { fieldErrors, text, typedIn } from "../form";
import { formatPeso } from "../money";
import { pictureType } from "../picture-type";
import { explain } from "../problem";
import { publicClient } from "../supabase/public";
import { bookingCookie } from "./cookie";
import { bookingSchema } from "./schemas";
import { getShopCars, getShopPage } from "./shop";
import { parseTrip, priceKey, quote } from "./trip";

type Result = {
  done?: boolean;
  errors?: Record<string, string>;
  problem?: string;
  /** This car can't be reserved anymore, so other cars are offered. */
  gone?: boolean;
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

  const supabase = await publicClient();
  const { data, error } = await supabase.rpc("reserve_car", {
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
  });
  if (error) {
    refresh(); // shows the newest dates and prices
    return reasons[error.message] ?? { problem: explain(error) };
  }

  const [made] = data;
  const upload = await supabase.storage.from("renter-ids").upload(made.id_photo, photo, { contentType: "image/jpeg" });
  if (upload.error) {
    const undo = await supabase.rpc("undo_reservation", { id_photo: made.id_photo });
    if (undo.error) explain(undo.error);
    explain(upload.error);
    return { problem: "Your ID photo didn't upload, so the car isn't reserved yet. Please try again." };
  }

  (await cookies()).set(bookingCookie.name, bookingCookie.write(made.booking_code, phone), {
    ...cookieOptions,
    path: `/${slug}`,
    maxAge: 180 * 86_400,
  });
  return { done: true };
}
