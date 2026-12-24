import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { Category, Fuel, Transmission } from "../cars/models";
import { toManila } from "../date";
import { publicUrl, smallCopy } from "../supabase/files";
import { publicClient } from "../supabase/public";
import { bookingCookie } from "./cookie";

const photosOf = (paths: string[]) =>
  paths.map((path) => ({
    url: publicUrl("vehicle-photos", path),
    small: publicUrl("vehicle-photos", smallCopy(path)),
  }));

/** The shop behind a booking page, with only what renters may see. */
export const getShopPage = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{3,40}$/i.test(slug)) notFound();
  if (slug !== slug.toLowerCase()) redirect(`/${slug.toLowerCase()}`);
  const { data, error } = await (await publicClient()).rpc("shop_page", { shop_slug: slug });
  if (error) throw new Error(`Could not load the shop: ${error.message}`);
  if (!data.length) notFound();
  const [shop] = data;
  // The generated types don't know which ones can be empty.
  return {
    ...shop,
    slug,
    logo: shop.logo_url ? publicUrl("shop-assets", shop.logo_url) : null,
    messenger_url: shop.messenger_url as string | null,
    cancel_hours: shop.cancel_hours as number | null,
  };
});
export type ShopPage = Awaited<ReturnType<typeof getShopPage>>;

export const getShopCars = cache(async (slug: string) => {
  const { data, error } = await (await publicClient()).rpc("shop_cars", { shop_slug: slug });
  if (error) throw new Error(`Could not load the cars: ${error.message}`);
  return data.map(({ photo_paths, busy_from, busy_until, ...car }) => ({
    ...car,
    category: car.category as Category,
    transmission: car.transmission as Transmission,
    fuel_type: car.fuel_type as Fuel,
    plate_ending: car.plate_ending as string | null,
    self_drive_rate: car.self_drive_rate as number | null,
    with_driver_rate: car.with_driver_rate as number | null,
    sample_picture: car.sample_picture as string | null,
    features_notes: car.features_notes as string | null,
    photos: photosOf(photo_paths),
    /** When the car can't be booked, in Manila time. */
    busy: busy_from.map((from, i) => ({ from: toManila(new Date(from)), until: toManila(new Date(busy_until[i])) })),
  }));
});
export type RenterCar = Awaited<ReturnType<typeof getShopCars>>[number];

export async function getShopCar(slug: string, id: string) {
  return (await getShopCars(slug)).find((car) => car.id === id) ?? notFound();
}

/** The booking this phone made last at this shop. */
export async function getMyBooking(slug: string) {
  const mine = bookingCookie.read((await cookies()).get(bookingCookie.name)?.value);
  if (!mine) return null;
  const { data, error } = await (await publicClient()).rpc("find_booking", {
    shop_slug: slug,
    booking_code: mine.code,
    renter_phone: mine.phone,
  });
  if (error) throw new Error(`Could not load the booking: ${error.message}`);
  if (!data.length) return null;
  const { photo_paths, ...booking } = data[0];
  return {
    ...booking,
    category: booking.category as Category,
    sample_picture: booking.sample_picture as string | null,
    photos: photosOf(photo_paths),
  };
}
