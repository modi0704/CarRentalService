import "server-only";
import { bookingLooks } from "@/components/booking-badge";
import { methodName, paymentNames } from "../booking/money";
import { drives, scopes } from "../booking/trip";
import { reasons, type Reason } from "../calendar/words";
import { categories, fuels, statuses, transmissions, type Category, type Fuel, type Transmission } from "../cars/models";
import { getShopEvenClosed } from "../shop/shop";
import { getTeam } from "../shop/team";
import { createClient } from "../supabase/server";
import type { Sheet } from "./excel";

type Answer<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
const page = 1000; // the database never gives more at once

/** Reads everything, one page after the other. */
async function all<T>(read: (from: number, to: number) => Answer<T>) {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await read(rows.length, rows.length + page - 1);
    if (error) throw new Error(`Could not read the data: ${error.message}`);
    rows.push(...data!);
    if (data!.length < page) return rows;
  }
}

const date = (text: string | null) => text && new Date(text);
const text = (title: string, width?: number) => ({ title, width });
const day = (title: string) => ({ title, width: 22 });
const money = (title: string) => ({ title, width: 14, money: true });

/** All a shop has in RentaKo, without the pictures. Only its owner gets it. */
export async function shopData(): Promise<Sheet[]> {
  const [shop, supabase] = await Promise.all([getShopEvenClosed(), createClient()]);
  const [cars, bookings, blocks, branches, team] = await Promise.all([
    all((from, to) => supabase.from("vehicles").select("*").eq("business_id", shop.id).order("created_at").order("id").range(from, to)),
    all((from, to) =>
      supabase
        .from("bookings")
        .select("*, payments(type, method, amount, reference, created_at)")
        .eq("business_id", shop.id)
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
    all((from, to) => supabase.from("date_blocks").select("*").eq("business_id", shop.id).order("start_at").order("id").range(from, to)),
    all((from, to) => supabase.from("branches").select("*").eq("business_id", shop.id).order("name").range(from, to)),
    getTeam(),
  ]);
  const car = new Map(cars.map((one) => [one.id, one]));
  const branch = new Map(branches.map((one) => [one.id, one.name]));
  const branchOf = (id: string | undefined) => branch.get(car.get(id ?? "")?.branch_id ?? "");

  return [
    {
      name: "Bookings",
      columns: [
        text("Booking", 16), text("Status", 20), text("Renter", 24), text("Mobile"), text("Facebook or email", 24),
        text("Car", 24), text("Plate"), ...(branches.length ? [text("Branch", 18)] : []),
        text("Drive"), text("Trip"), text("Going to", 24), day("Pickup"), day("Return"), text("Days", 8),
        money("Rent"), money("Out-of-town extra"), money("Total"), money("Reservation fee"), money("Security deposit"),
        day("Picked up"), day("Returned"), money("Deposit kept"), text("Why it was kept", 24),
        day("Cancelled on"), text("Cancelled by"), text("Why cancelled", 24), money("To give back"),
        text("Notes", 30), day("Booked on"),
      ],
      rows: bookings.map((one) => [
        one.code, bookingLooks[one.status].children, one.customer_name, one.customer_phone, one.customer_social_or_email,
        car.get(one.vehicle_id)?.name_model, car.get(one.vehicle_id)?.plate_number, ...(branches.length ? [branchOf(one.vehicle_id)] : []),
        drives[one.drive_option], scopes[one.trip_scope], one.destination, date(one.pickup_at), date(one.return_at), one.total_days,
        one.base_rent_total, one.surcharge_total, one.grand_total, one.reservation_fee, one.security_deposit,
        date(one.picked_up_at), date(one.returned_at), one.deposit_kept || null, one.deposit_kept_reason,
        date(one.cancelled_at), one.cancelled_by && (one.cancelled_by === "shop" ? "Shop" : "Renter"), one.cancelled_reason, one.refund_due || null,
        one.admin_notes, date(one.created_at),
      ]),
    },
    {
      name: "Payments",
      columns: [day("Date"), text("Booking", 16), text("Renter", 24), text("What", 18), text("How"), money("Money in"), money("Money out")],
      rows: bookings
        .flatMap((one) => one.payments.map((payment) => ({ one, payment })))
        .sort((a, b) => Date.parse(a.payment.created_at) - Date.parse(b.payment.created_at))
        .map(({ one, payment: { type, method, amount, created_at } }) => {
          const out = type === "refund" || type === "deposit_refund";
          return [date(created_at), one.code, one.customer_name, paymentNames[type], methodName(method), out ? null : amount, out ? amount : null];
        }),
    },
    {
      name: "Cars",
      columns: [
        text("Car", 26), text("Plate"), ...(branches.length ? [text("Branch", 18)] : []), text("Type"), text("Transmission"), text("Seats", 8), text("Fuel"),
        money("Self-drive a day"), money("With driver a day"), money("Out-of-town extra"), money("Security deposit"),
        text("Status"), text("Good to know", 30), day("Added on"), day("Archived on"),
      ],
      rows: cars.map((one) => [
        one.name_model, one.plate_number, ...(branches.length ? [branchOf(one.id)] : []),
        categories[one.category as Category], transmissions[one.transmission as Transmission], one.seats, fuels[one.fuel_type as Fuel],
        one.self_drive_rate, one.with_driver_rate, one.out_of_town_surcharge, one.security_deposit ?? shop.usual_deposit,
        one.archived_at ? "Archived" : statuses[one.status], one.features_notes, date(one.created_at), date(one.archived_at),
      ]),
    },
    {
      name: "Blocked dates",
      columns: [text("Car", 26), text("Plate"), day("From"), day("Until"), text("Why", 16), text("Note", 30)],
      rows: blocks.map((one) => [
        car.get(one.vehicle_id)?.name_model, car.get(one.vehicle_id)?.plate_number,
        date(one.start_at), date(one.end_at), reasons[one.reason as Reason], one.notes,
      ]),
    },
    ...(branches.length
      ? [{ name: "Branches", columns: [text("Branch", 24), text("Address", 40)], rows: branches.map((one) => [one.name, one.address]) }]
      : []),
    {
      name: "Shop",
      columns: [text("What", 24), text("", 40)],
      rows: [
        ["Name", shop.name],
        ["City", shop.base_city],
        ["Booking page", shop.slug],
        ["Messenger", shop.messenger_url],
        ["GCash", [shop.gcash_name, shop.gcash_number].filter(Boolean).join(", ")],
        ["Maya", [shop.maya_name, shop.maya_number].filter(Boolean).join(", ")],
        ["Bank", [shop.bank_name, shop.bank_account_name, shop.bank_account_number].filter(Boolean).join(", ")],
        ...team.map((one) => [one.role === "owner" ? "Owner" : "Team", `${one.name || ""} (${one.email})`.trim()]),
      ],
    },
  ];
}
