import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { Category, Fuel, Transmission } from "../cars/models";
import { toManila } from "../date";
import { publicUrl, smallCopy } from "../supabase/files";
import { lookOf } from "../shop/look";
import { publicClient } from "../supabase/public";
import { bookingCookie } from "./cookie";
import type { Payment } from "./money";

const photosOf = (paths: string[]) =>
  paths.map((path) => ({
    url: publicUrl("vehicle-photos", path),
    small: publicUrl("vehicle-photos", smallCopy(path)),
  }));

const isSlug = (text: string) => /^[a-z0-9-]{3,40}$/i.test(text);
const loadShop = cache(async (slug: string) => (await publicClient()).rpc("shop_page", { shop_slug: slug }));

/** Name, colors and icon for around the page. Never stops the page: that one says what is wrong. */
export async function getShopLook(slug: string) {
  const [shop] = (isSlug(slug) && (await loadShop(slug)).data) || [];
  if (!shop) return {};
  if (!shop.own_look) return { name: shop.name };
  return {
    name: shop.name,
    look: lookOf(shop.brand_color, shop.brand_button_color),
    icon: shop.logo_url ? publicUrl("shop-assets", shop.logo_url) : undefined,
  };
}

/** The shop behind a booking page, with only what renters may see. */
export const getShopPage = cache(async (slug: string) => {
  if (!isSlug(slug)) notFound();
  if (slug !== slug.toLowerCase()) redirect(`/${slug.toLowerCase()}`);
  const { data, error } = await loadShop(slug);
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
    branch_name: car.branch_name as string | null,
    branch_address: car.branch_address as string | null,
    photos: photosOf(photo_paths),
    /** When the car can't be booked, in Manila time. */
    busy: busy_from.map((from, i) => ({ from: toManila(new Date(from)), until: toManila(new Date(busy_until[i])) })),
  }));
});
export type RenterCar = Awaited<ReturnType<typeof getShopCars>>[number];

export async function getShopCar(slug: string, id: string) {
  return (await getShopCars(slug)).find((car) => car.id === id) ?? notFound();
}

export type WayToPay = {
  method: "gcash" | "maya" | "bank";
  bank: string | null;
  name: string | null;
  number: string | null;
  qr: string | null;
};

/** The booking this phone opened last at this shop. */
export async function getMyBooking(slug: string) {
  const key = bookingCookie.read((await cookies()).get(bookingCookie.name)?.value);
  if (!key) return null;
  const { data, error } = await (await publicClient()).rpc("my_booking", { shop_slug: slug, key });
  if (error) throw new Error(`Could not load the booking: ${error.message}`);
  if (!data.length) return null;
  const { photo_paths, ...booking } = data[0];
  return {
    ...booking,
    category: booking.category as Category,
    sample_picture: booking.sample_picture as string | null,
    branch_name: booking.branch_name as string | null,
    branch_address: booking.branch_address as string | null,
    refund_until: booking.refund_until as string | null,
    receipt_sent_at: booking.receipt_sent_at as string | null,
    receipt_checked_at: booking.receipt_checked_at as string | null,
    cancelled_by: booking.cancelled_by as "renter" | "shop" | null,
    cancelled_reason: booking.cancelled_reason as string | null,
    deposit_kept_reason: booking.deposit_kept_reason as string | null,
    deposit_returned_at: booking.deposit_returned_at as string | null,
    pay_to: (booking.pay_to as WayToPay[]).map((way) => ({ ...way, qr: way.qr && publicUrl("shop-assets", way.qr) })),
    payments: booking.payments as Payment[],
    photos: photosOf(photo_paths),
  };
}
export type MyBooking = NonNullable<Awaited<ReturnType<typeof getMyBooking>>>;
