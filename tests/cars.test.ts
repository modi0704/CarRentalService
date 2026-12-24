import { existsSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { carLimit, waysToGrow, type Plan } from "@/lib/cars/limit";
import { models } from "@/lib/cars/models";
import { carSchema, toPlate } from "@/lib/cars/schemas";
import { carCount } from "@/lib/cars/words";
import { fieldErrors } from "@/lib/form";
import { matches } from "@/lib/search";

const plan = (id: string, vehicle_limit: number | null, month: number, year: number, extra = true): Plan => ({
  id,
  name: id,
  vehicle_limit,
  price_monthly: month,
  price_annual: year,
  extra_vehicle_price_monthly: extra ? 200 : null,
  extra_vehicle_price_annual: extra ? 2000 : null,
  max_admin_users: null,
  features: {},
});
const plans = [
  plan("starter", 3, 499, 4990),
  plan("growth", 8, 999, 9990),
  plan("business", 15, 1799, 17990),
  plan("premium", null, 3499, 34990, false),
];
const monthly = { billing_cycle: "monthly", extra_vehicles: 0, locked_price_monthly: null } as const;

describe("extra car or upgrade", () => {
  // From the table in the spec.
  test.each([
    ["starter", 3, "extra", 699, "growth", 999],
    ["starter", 4, "extra", 899, "growth", 999],
    ["starter", 5, "upgrade", 1099, "growth", 999],
    ["growth", 10, "extra", 1599, "business", 1799],
    ["growth", 11, "upgrade", 1799, "business", 1799],
    ["business", 15, "extra", 1999, "premium", 3499],
    ["business", 22, "extra", 3399, "premium", 3499],
    ["business", 23, "upgrade", 3599, "premium", 3499],
  ])("%s with %i cars: %s", (id, cars, best, extra, upgrade, price) => {
    for (const [cycle, months] of [["monthly", 1], ["annual", 10]] as const) {
      const ways = waysToGrow(plans, id, { ...monthly, billing_cycle: cycle }, cars);
      expect(ways).toMatchObject({
        best,
        extra: { total: extra * months, limit: cars + 1, more: cars + 1 - plans.find((p) => p.id === id)!.vehicle_limit! },
        upgrade: { name: upgrade, total: price * months },
      });
    }
  });

  test("extra cars the shop already pays for are in the total, not in what it adds", () =>
    expect(waysToGrow(plans, "starter", { ...monthly, extra_vehicles: 1 }, 4).extra).toMatchObject({ total: 899, more: 1 }));

  test("an upgrade always has room for all the cars", () =>
    expect(waysToGrow(plans, "starter", monthly, 15).upgrade).toMatchObject({ name: "premium" }));

  test("a founding shop keeps its own price", () => {
    const ways = waysToGrow(plans, "starter", { ...monthly, locked_price_monthly: 399 }, 5);
    expect(ways).toMatchObject({ best: "upgrade", extra: { total: 999 }, upgrade: { total: 999 } });
  });

  test("the limit is the plan's cars plus the extra ones", () => {
    expect(carLimit({ extra_vehicles: 2, plan: plans[0] })).toBe(5);
    expect(carLimit({ extra_vehicles: 2, plan: plans[3] })).toBeNull();
    expect(carCount(1, 1)).toBe("1 of 1 car used");
    expect(carCount(6, 8)).toBe("6 of 8 cars used");
    expect(carCount(1, null)).toBe("1 car");
  });
});

describe("car details", () => {
  const good = {
    name_model: " Toyota Vios ",
    plate_number: "nbc-1234",
    category: "sedan",
    transmission: "automatic",
    seats: "5",
    fuel_type: "gasoline",
    self_drive_rate: "₱1,500",
    with_driver_rate: "",
    out_of_town_surcharge: "",
    security_deposit: "3,000",
    status: "available",
    features_notes: "",
  };
  const errorsFor = (changes: object) => {
    const result = carSchema.safeParse({ ...good, ...changes });
    return result.success ? [] : Object.keys(fieldErrors(result.error));
  };

  test("what people type is cleaned up", () => {
    expect(carSchema.parse(good)).toMatchObject({
      name_model: "Toyota Vios",
      plate_number: "NBC 1234",
      seats: 5,
      self_drive_rate: 1500,
      with_driver_rate: null,
      out_of_town_surcharge: 0,
      security_deposit: 3000,
      features_notes: null,
    });
    expect(toPlate("  nab   4567 ")).toBe("NAB 4567");
    expect(carSchema.parse({ ...good, plate_number: " - " }).plate_number).toBeNull();
  });

  test.each([
    ["no price at all", { self_drive_rate: "" }, ["self_drive_rate"]],
    ["only with a driver", { self_drive_rate: "", with_driver_rate: "2500" }, []],
    ["a price of 0", { self_drive_rate: "0" }, ["self_drive_rate"]],
    ["words as a price", { with_driver_rate: "abc" }, ["with_driver_rate"]],
    ["centavos", { self_drive_rate: "1500.50" }, ["self_drive_rate"]],
    ["nothing chosen", { category: "", transmission: "", fuel_type: "", seats: "" }, ["category", "transmission", "seats", "fuel_type"]],
    ["several mistakes at once", { transmission: "", self_drive_rate: "" }, ["transmission", "self_drive_rate"]],
    ["one wrong price is one mistake", { self_drive_rate: "abc" }, ["self_drive_rate"]],
    ["a strange plate", { plate_number: "NBC_123!" }, ["plate_number"]],
    ["a made-up status", { status: "sold" }, ["status"]],
  ])("%s", (_, changes, errors) => expect(errorsFor(changes)).toEqual(errors));
});

test("every model has its picture, once", () => {
  expect(models).toHaveLength(30);
  expect(new Set(models.map((m) => m.id)).size).toBe(30);
  for (const { id } of models) expect(existsSync(`public/cars/${id}.svg`), id).toBe(true);
});

test("search doesn't mind spaces, dashes or capitals", () => {
  expect(matches("Toyota HiAce Commuter", "hi ace")).toBe(true);
  expect(matches("Honda BR-V 7-seater", "brv")).toBe(true);
  expect(matches("Toyota Vios NBC 1234", "vios 1234")).toBe(true);
  expect(matches("Toyota Vios", "")).toBe(true);
  expect(matches("Toyota Vios", "honda")).toBe(false);
});
