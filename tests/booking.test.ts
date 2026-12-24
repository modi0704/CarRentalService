import { describe, expect, test } from "vitest";
import {
  busyUntil, datesProblem, isFullDay, isTooSoon, parseTrip, payBefore, quote, readTrip, tripDays, tripQuery, type Trip,
} from "@/lib/booking/trip";
import { bookingSchema } from "@/lib/booking/schemas";
import { addDays, formatDateTime, fromManila, toManila } from "@/lib/date";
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
    expect(problem(trip.pickup, trip.pickup)).toMatch(/after the pickup/);
    expect(problem(trip.pickup, "2027-03-27T08:00")).toBeUndefined();
    expect(problem(trip.pickup, "2027-03-27T08:30")).toMatch(/90 days/);
    expect(problem("2027-12-25T08:00", "2027-12-26T08:00")).toBeUndefined();
    expect(problem("2027-12-26T08:00", "2027-12-27T08:00")).toMatch(/a year/);
  });
  test("less than 2 hours before pickup is too soon", () => {
    expect(isTooSoon({ ...trip, pickup: "2026-12-26T01:00" }, now)).toBe(true);
    expect(isTooSoon({ ...trip, pickup: "2026-12-26T01:30" }, now)).toBe(false);
  });
  test("the time to pay is cut only when pickup is near", () => {
    expect(payBefore(trip, 12, now)).toBeNull();
    expect(payBefore(trip, 48, now)).toEqual(fromManila("2026-12-27T07:00"));
  });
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
