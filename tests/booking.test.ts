import { describe, expect, test } from "vitest";
import {
  busyUntil, datesProblem, isFullDay, isTooSoon, parseTrip, payBefore, quote, readTrip, refundUntil, tripDays, tripQuery, type Trip,
} from "@/lib/booking/trip";
import { moneyOf, type Payment } from "@/lib/booking/money";
import { bookingSchema, findSchema } from "@/lib/booking/schemas";
import { cancelSchema, depositSchema, paymentSchema, pickupSchema, returnSchema } from "@/lib/bookings/schemas";
import { addDays, formatDateTime, fromManila, timeLeft, toManila } from "@/lib/date";
import { fieldErrors } from "@/lib/form";

const now = new Date("2026-12-25T15:20:00Z"); // 11:20 PM in Manila
const trip: Trip = { pickup: "2026-12-27T08:00", back: "2026-12-29T08:00", drive: "self_drive", scope: "in_town" };
const read = (query: string) => readTrip(new URLSearchParams(query), now);

describe("dates", () => {
  test("are always Manila time", () => {
    expect(toManila(now)).toBe("2026-12-25T23:20");
    expect(fromManila("2026-12-27T08:00").toISOString()).toBe("2026-12-27T00:00:00.000Z");
    expect(formatDateTime(fromManila("2026-12-27T08:00"))).toBe("Dec 27, 2026, 8:00 AM");
    expect(formatDateTime(fromManila("2026-12-27T00:30"))).toBe("Dec 27, 2026, 12:30 AM");
  });
  test("moving over the end of a month, a year and Feb 29", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
  test.each([
    ["2026-12-27T08:30", 1],
    ["2026-12-28T08:00", 1],
    ["2026-12-28T08:30", 2],
    ["2026-12-29T08:00", 2],
  ])("until %s is %i day(s)", (back, days) => expect(tripDays({ ...trip, back })).toBe(days));
  test("wrong dates have a reason", () => {
    const problem = (pickup: string, back: string) => datesProblem({ pickup, back }, now);
    expect(problem(trip.pickup, trip.back)).toBeUndefined();
    expect(problem("2026-12-25T23:00", trip.back)).toMatch(/passed/);
    expect(problem(trip.pickup, trip.pickup)).toMatch(/after the first/);
    expect(problem(trip.pickup, "2027-03-27T08:00")).toBeUndefined();
    expect(problem(trip.pickup, "2027-03-27T08:30")).toMatch(/90 days/);
    expect(problem("2027-12-25T08:00", "2027-12-26T08:00")).toBeUndefined();
    expect(problem("2027-12-25T23:00", "2027-12-26T08:00")).toBeUndefined();
    expect(problem("2027-12-25T23:30", "2027-12-26T08:00")).toMatch(/a year/); // to the minute, like the database
  });
  test("less than 2 hours before pickup is too soon", () => {
    expect(isTooSoon({ ...trip, pickup: "2026-12-26T01:00" }, now)).toBe(true);
    expect(isTooSoon({ ...trip, pickup: "2026-12-26T01:30" }, now)).toBe(false);
  });
  test("the time to pay is cut only when pickup is near", () => {
    expect(payBefore(trip, 12, now)).toBeNull();
    expect(payBefore(trip, 48, now)).toEqual(fromManila("2026-12-27T07:00"));
  });
  test("until when the fee goes back", () => {
    const rule = (cancel_hours: number) => ({ cancel_rule: "refundable_before", cancel_hours }) as const;
    expect(refundUntil(trip, rule(24), now)).toEqual(fromManila("2026-12-26T08:00"));
    expect(refundUntil(trip, rule(48), now)).toBeNull(); // already too late when booking
    expect(refundUntil(trip, { cancel_rule: "non_refundable", cancel_hours: null }, now)).toBeNull();
  });
  test.each([
    [9 * 60 + 41.2, "9 hrs 42 min"],
    [60, "1 hr"],
    [59.5, "1 hr"],
    [12, "12 min"],
    [0.1, "1 min"],
    [-5, "0 min"],
    [1440 + 61, "1 day 1 hr"],
    [7 * 1440, "7 days"],
  ])("%d minutes is %s", (minutes, text) => expect(timeLeft(minutes * 60_000)).toBe(text));
});

describe("the trip in the page's address", () => {
  test("goes in and comes out the same", () => {
    const other: Trip = { ...trip, drive: "with_driver", scope: "out_of_town" };
    for (const one of [trip, other]) expect(read(tripQuery(one))).toEqual(one);
  });
  test.each([
    "",
    "pickup=hello&return=there",
    "pickup=2026-02-30T08:00&return=2026-03-02T08:00",
    "pickup=2026-12-27T08:10&return=2026-12-29T08:00",
    "pickup=2020-12-27T08:00&return=2020-12-29T08:00",
    "pickup=2026-12-29T08:00&return=2026-12-27T08:00",
  ])("anything wrong becomes tomorrow at 8 AM: %s", (query) => {
    expect(parseTrip(new URLSearchParams(query), now)).toBeNull();
    expect(read(query)).toEqual({ ...trip, pickup: "2026-12-26T08:00", back: "2026-12-27T08:00" });
  });
  test("a made-up choice is ignored", () =>
    expect(read(`${tripQuery(trip)}&x=1`.replace("self_drive", "toString").replace("in_town", "moon"))).toEqual(trip));
});

describe("is it free?", () => {
  const busy = [
    { from: "2026-12-20T08:00", until: "2026-12-27T08:00" },
    { from: "2026-12-29T08:00", until: "2026-12-31T00:00" },
    { from: "2027-01-05T08:00", until: "2027-01-06T08:00" },
  ];
  test("touching times are fine", () => expect(busyUntil(busy, trip)).toBeUndefined());
  test("tells when it's free again", () => {
    expect(busyUntil(busy, { ...trip, back: "2026-12-29T08:30" })).toBe("2026-12-31T00:00");
    expect(busyUntil(busy, { ...trip, back: "2027-01-05T09:00" })).toBe("2027-01-06T08:00");
    expect(busyUntil(busy, { ...trip, pickup: "2026-12-27T07:30" })).toBe("2026-12-27T08:00");
  });
  test("full days", () => {
    expect(["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"].map((d) => isFullDay(busy, d)))
      .toEqual([true, false, false, false, true, false]);
  });
});

test("a car without this kind of price isn't offered", () => {
  const car = { self_drive_rate: null, with_driver_rate: 2500, out_of_town_surcharge: 0, security_deposit: 0 };
  const fee = { reservation_fee_type: "fixed", reservation_fee_value: 500 } as const;
  expect(quote(car, fee, trip)).toBeNull();
  expect(quote(car, fee, { ...trip, drive: "with_driver" })).toMatchObject({ days: 2, total: 5000, payNow: 500, payLater: 4500 });
});

test("renter details are cleaned up, and every mistake shows at once", () => {
  const good = { destination: " Davao City ", name: " Maria Santos ", phone: "+63 917 123 4567", contact: "" };
  expect(bookingSchema.parse(good)).toEqual({ destination: "Davao City", name: "Maria Santos", phone: "09171234567", contact: null });
  const bad = bookingSchema.safeParse({ destination: "", name: "", phone: "123", contact: "" });
  expect(Object.keys(fieldErrors(bad.error!))).toEqual(["destination", "name", "phone"]);
});

test.each(["RK-2026-4821", "rk 2026 4821", " 20264821 ", "2026-4821"])("booking number: %s", (code) =>
  expect(findSchema.parse({ code, phone: "0917 123 4567" })).toEqual({ code: "RK-2026-4821", phone: "09171234567" }),
);
test("half a booking number is refused", () => {
  for (const code of ["", "4821", "RK-2026", "RK-2026-48"])
    expect(findSchema.safeParse({ code, phone: "09171234567" }).success).toBe(false);
});

describe("money of a booking", () => {
  const booking = { grand_total: 3600, security_deposit: 3000, refund_due: 0 };
  const pay = (type: Payment["type"], amount: number): Payment => ({ type, amount, method: "cash", created_at: "" });
  test("what is paid and what is left", () => {
    expect(moneyOf(booking, [])).toMatchObject({ paid: 0, toPay: 3600, deposit: 0, depositToPay: 3000 });
    const paid = moneyOf(booking, [pay("reservation_fee", 500), pay("balance", 1000.1), pay("balance", 0.2), pay("deposit", 3000)]);
    expect(paid).toMatchObject({ paid: 1500.3, toPay: 2099.7, deposit: 3000, depositToPay: 0, toRefund: 0 });
  });
  test("refunds don't change what was paid", () => {
    const money = moneyOf({ ...booking, refund_due: 500 }, [pay("reservation_fee", 500), pay("refund", 200)]);
    expect(money).toMatchObject({ paid: 500, refunded: 200, toRefund: 300 });
  });
});

describe("the shop's forms", () => {
  test("a kept part of the deposit needs an amount and a reason", () => {
    const typed = { back: "all", how: "cash", kept: "", reason: "" };
    expect(depositSchema.parse(typed)).toEqual({ back: "all", how: "cash", kept: 0, reason: undefined });
    const part = depositSchema.safeParse({ ...typed, back: "part" });
    expect(Object.keys(fieldErrors(part.error!))).toEqual(["kept", "reason"]);
    expect(depositSchema.parse({ ...typed, back: "part", kept: "₱500", reason: " Scratch " })).toMatchObject({ kept: 500, reason: "Scratch" });
  });
  test("payments need a way and an amount", () => {
    expect(paymentSchema.parse({ how: "gcash", amount: "3,100" })).toEqual({ how: "gcash", amount: 3100 });
    expect(Object.keys(fieldErrors(paymentSchema.safeParse({ how: "", amount: "0" }).error!))).toEqual(["how", "amount"]);
    expect(paymentSchema.safeParse({ how: "gateway", amount: "1" }).success).toBe(false);
  });
  test("at pickup and return, money can also come later", () => {
    const onScreen = { paid_amount: "2500", deposit_amount: "3000" };
    const seen = { paid_amount: 2500, deposit_amount: 3000 };
    expect(pickupSchema.parse({ paid: "cash", deposit: "later", ...onScreen })).toEqual({ paid: "cash", deposit: undefined, ...seen });
    expect(Object.keys(fieldErrors(pickupSchema.safeParse({ paid: "", deposit: "", ...onScreen }).error!))).toEqual(["paid", "deposit"]);
    const typed = { paid: "later", back: "later", how: "", kept: "", reason: "", ...onScreen };
    expect(returnSchema.parse(typed)).toEqual({ paid: undefined, back: "later", how: undefined, kept: 0, reason: undefined, ...seen });
    expect(returnSchema.parse({ ...typed, back: "part", how: "gcash", kept: "500", reason: "Scratch" })).toMatchObject({ kept: 500, how: "gcash" });
    expect(Object.keys(fieldErrors(returnSchema.safeParse({ ...typed, paid: "", back: "" }).error!))).toEqual(["paid", "back"]);
    expect(Object.keys(fieldErrors(returnSchema.safeParse({ ...typed, back: "all" }).error!))).toEqual(["how"]);
  });
  test("cancelling needs a reason and a choice about the fee", () =>
    expect(Object.keys(fieldErrors(cancelSchema.safeParse({ reason: "", fee: "" }).error!))).toEqual(["reason", "fee"]));
});
