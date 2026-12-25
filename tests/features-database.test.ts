// What each plan includes: reports, own colors and branches. Also that plans can't be tricked.
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test } from "vitest";
import { as, book, db, makeShop, refused, type Shop } from "./database-tools";

type Plan = "starter" | "growth" | "business" | "premium";

let shop: Shop;
let other: Shop;
const slug = "test-features";

const rows = async (sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows;
const setPlan = (plan: Plan, of = shop, status = "active") =>
  db.query("update subscriptions set plan_id = $2, status = $3, trial_ends_at = now() + interval '1 day' where business_id = $1", [of.business, plan, status]);
const colors = (main: string | null, button: string | null, user = shop.owner, of = shop) =>
  as(user, async () => (await db.query("update businesses set brand_color = $2, brand_button_color = $3 where id = $1", [of.business, main, button])).rowCount);
const page = async () => (await as(null, () => rows("select * from shop_page($1)", [slug])))[0];
const cars = () => as(null, () => rows("select * from shop_cars($1)", [slug]));
const save = (name: string, more: { address?: string; in?: string[]; out?: string[]; branch?: string } = {}, user = shop.owner) =>
  as(user, async () => (await rows("select save_branch($1, $2, $3, $4, $5) as id", [name, more.address ?? null, more.in ?? [], more.out ?? [], more.branch ?? null]))[0].id as string);
const branchesOf = (user: string) => as(user, () => rows("select name from branches order by name"));
const at = async (car: string) => (await rows("select branch_id from vehicles where id = $1", [car]))[0].branch_id;

beforeEach(async () => {
  [shop, other] = [await makeShop(db, slug), await makeShop(db, "test-features-two")];
});

describe("own colors", () => {
  test("only Premium can set them", async () => {
    for (const plan of ["starter", "growth", "business"] as const) {
      await setPlan(plan);
      expect(await refused(() => colors("#0F766E", null)), plan).toBe("not_in_plan");
    }
    await setPlan("business", shop, "trial");
    expect(await refused(() => colors("#0F766E", null)), "trial").toBe("not_in_plan");
    await setPlan("premium");
    expect(await colors("#0F766E", "#FFCB2E")).toBe(1);
    expect(await page()).toMatchObject({ own_look: true, brand_color: "#0F766E", brand_button_color: "#FFCB2E" });
  });

  test("other changes to the shop still work on every plan", async () => {
    await setPlan("starter");
    expect(await as(shop.owner, async () => (await db.query("update businesses set name = 'New name', brand_color = null where id = $1", [shop.business])).rowCount)).toBe(1);
  });

  test("a smaller plan hides them, and Premium brings them back", async () => {
    await setPlan("premium");
    await colors("#0F766E", null);
    await setPlan("business");
    expect(await page()).toMatchObject({ own_look: false, brand_color: null, brand_button_color: null });
    await setPlan("premium");
    expect(await page()).toMatchObject({ own_look: true, brand_color: "#0F766E" });
  });

  test("not by admins, other shops, or a locked shop, and only real colors", async () => {
    await setPlan("premium");
    await setPlan("premium", other);
    expect(await colors("#0F766E", null, shop.admin)).toBe(0);
    expect(await colors("#0F766E", null, other.owner)).toBe(0);
    expect(await refused(() => colors("red;}", null))).toMatch(/brand_color/);
    await setPlan("premium", shop, "locked");
    expect(await colors("#0F766E", null)).toBe(0);
    expect((await page()).own_look).toBe(true);
  });
});

describe("branches", () => {
  test("only Premium can add them", async () => {
    for (const plan of ["starter", "growth", "business"] as const) {
      await setPlan(plan);
      expect(await refused(() => save("Butuan")), plan).toBe("not_in_plan");
    }
    await setPlan("premium");
    const butuan = await save(" Butuan ", { address: "J.C. Aquino Ave", in: [shop.car] });
    expect(await at(shop.car)).toBe(butuan);
    expect(await branchesOf(shop.admin)).toEqual([{ name: "Butuan" }]);
    expect((await cars()).map((car) => [car.branch_name, car.branch_address])).toEqual(
      expect.arrayContaining([["Butuan", "J.C. Aquino Ave"], [null, null]]),
    );
  });

  test("a smaller plan hides them everywhere, and Premium brings them back", async () => {
    await setPlan("premium");
    const butuan = await save("Butuan", { in: [shop.car, shop.car2] });
    const key = randomUUID();
    await book(db, shop, "2030-01-01T08:00+08", "2030-01-02T08:00+08", { renter_key: key, customer_name: "Ana Cruz" });
    const mine = async () => (await as(null, () => rows("select branch_name from my_booking($1, $2)", [slug, key])))[0].branch_name;
    const found = () => as(shop.admin, () => rows("select id from find_bookings($1, null, 'butuan ana')", [shop.business]));
    expect([await mine(), (await found()).length]).toEqual(["Butuan", 1]);

    await setPlan("business");
    expect(await branchesOf(shop.owner)).toEqual([]);
    expect((await cars()).map((car) => car.branch_name)).toEqual([null, null]);
    expect([await mine(), (await found()).length]).toEqual([null, 0]);
    expect(await as(shop.owner, async () => (await db.query("delete from branches")).rowCount)).toBe(0);

    await setPlan("premium");
    expect(await at(shop.car)).toBe(butuan);
    expect(await mine()).toBe("Butuan");
  });

  test("changing one only moves the cars that were ticked or unticked", async () => {
    await setPlan("premium");
    const butuan = await save("Butuan", { in: [shop.car, shop.car2] });
    const surigao = await save("Surigao");
    await save("Surigao City", { branch: surigao, in: [shop.car] });
    // The page still showed this car in Butuan. Unticking it there must not undo the move.
    await save("Butuan", { branch: butuan, out: [shop.car] });
    expect([await at(shop.car), await at(shop.car2)]).toEqual([surigao, butuan]);
    await save("Butuan", { branch: butuan, out: [shop.car2] });
    expect(await at(shop.car2)).toBeNull();
  });

  test("names are used once in a shop, and there is a limit", async () => {
    await setPlan("premium");
    await setPlan("premium", other);
    await save("Butuan");
    expect(await refused(() => save("butuan "))).toBe("branches_name");
    expect(await refused(() => save("B"))).toBe("branch_name");
    expect(await refused(() => save("Cagayan", { address: "x" }))).toBe("branch_address");
    await save("Butuan", {}, other.owner);
    await db.query("insert into branches (business_id, name) select $1, 'Branch ' || i from generate_series(1, 49) i", [shop.business]);
    expect(await refused(() => save("One more"))).toBe("too_many_branches");
  });

  test("removing one keeps its cars", async () => {
    await setPlan("premium");
    await save("Butuan", { in: [shop.car] });
    expect(await as(shop.admin, async () => (await db.query("delete from branches")).rowCount)).toBe(0);
    expect(await as(shop.owner, async () => (await db.query("delete from branches")).rowCount)).toBe(1);
    expect(await at(shop.car)).toBeNull();
  });

  test("admins and locked shops can't change them, but the team can move a car", async () => {
    await setPlan("premium");
    const butuan = await save("Butuan");
    expect(await refused(() => save("Surigao", {}, shop.admin))).toBe("not_allowed");
    await as(shop.admin, () => db.query("update vehicles set branch_id = $2 where id = $1", [shop.car, butuan]));
    expect(await at(shop.car)).toBe(butuan);
    await setPlan("premium", shop, "locked");
    expect(await refused(() => save("Surigao"))).toBe("not_allowed");
    expect(await as(shop.owner, async () => (await db.query("delete from branches")).rowCount)).toBe(0);
    expect(await branchesOf(shop.owner)).toHaveLength(1);
  });

  test("shops never touch each other's branches or cars", async () => {
    await setPlan("premium");
    await setPlan("premium", other);
    const butuan = await save("Butuan", { in: [shop.car] });
    expect(await branchesOf(other.owner)).toEqual([]);
    expect(await refused(() => save("Mine now", { branch: butuan }, other.owner))).toBe("not_found");
    expect(await refused(() => as(other.owner, () => db.query("update vehicles set branch_id = $2 where id = $1", [other.car, butuan])))).toMatch(/branch/);
    await save("Theirs", { in: [shop.car, other.car], out: [shop.car2] }, other.owner);
    expect(await at(shop.car)).toBe(butuan);
    expect(await as(other.owner, async () => (await db.query("delete from branches where id = $1", [butuan])).rowCount)).toBe(0);
    expect(await refused(() => as(shop.owner, () => db.query("insert into branches (business_id, name) values ($1, 'By hand')", [shop.business])))).toMatch(/permission denied/);
    expect(await refused(() => as(shop.owner, () => db.query("update branches set name = 'By hand'")))).toMatch(/permission denied/);
    for (const sql of ["select * from branches", "select save_branch('Hello')"])
      expect(await refused(() => as(null, () => db.query(sql)))).toMatch(/permission denied/);
  });
});

describe("reports", () => {
  const [may, june, july] = ["2026-05-01T00:00+08", "2026-06-01T00:00+08", "2026-07-01T00:00+08"];
  const pay = (booking: string, type: string, amount: number, at: string) =>
    db.query("insert into payments (booking_id, type, method, amount, created_at) values ($1, $2, 'cash', $3, $4)", [booking, type, amount, at]);
  const ask = (name: string, user = shop.owner, from = june, until = july) =>
    as(user, () => rows(`select * from ${name}($1, $2, $3)`, [shop.business, from, until]));
  const months = (user = shop.owner, year = 2026) => as(user, () => rows("select month::text, received::float, refunded::float from report_months($1, $2)", [shop.business, year]));

  beforeEach(async () => {
    await db.query("update vehicles set created_at = $2 where business_id = $1", [shop.business, may]);
  });

  test("money by month, in Manila time, without deposits", async () => {
    const trip = await book(db, shop, "2026-06-10T08:00+08", "2026-06-12T08:00+08");
    await pay(trip, "reservation_fee", 500, "2026-05-31T23:59+08");
    await pay(trip, "balance", 2500.5, "2026-06-01T00:00+08");
    await pay(trip, "refund", 200, "2026-06-30T23:59+08");
    await pay(trip, "deposit", 3000, "2026-06-10T08:00+08");
    await pay(await book(db, other, "2026-06-10T08:00+08", "2026-06-12T08:00+08"), "balance", 9999, "2026-06-10T08:00+08");
    const year = await months();
    expect(year).toHaveLength(12);
    expect(year.slice(4, 7)).toEqual([
      { month: "2026-05-01", received: 500, refunded: 0 },
      { month: "2026-06-01", received: 2500.5, refunded: 200 },
      { month: "2026-07-01", received: 0, refunded: 0 },
    ]);
    expect(await months(shop.owner, 2025)).toEqual(expect.arrayContaining([{ month: "2025-06-01", received: 0, refunded: 0 }]));
  });

  test("bookings by how they stand now", async () => {
    const made = (created_at: string, more: Record<string, unknown>, day: number) =>
      book(db, shop, `2030-01-${day}T08:00+08`, `2030-01-${day}T18:00+08`, { created_at, ...more });
    await made("2026-06-01T00:00+08", {}, 10);
    await made("2026-06-15T00:00+08", { status: "cancelled" }, 11);
    await made("2026-06-30T23:59+08", { status: "held", hold_expires_at: "2026-07-01T10:00+08" }, 12);
    await made("2026-07-01T00:00+08", {}, 13);
    expect((await ask("report_bookings")).sort((a, b) => a.status.localeCompare(b.status))).toEqual([
      { status: "cancelled", bookings: 1 },
      { status: "confirmed", bookings: 1 },
      { status: "expired", bookings: 1 },
    ]);
  });

  test("each car: money, trips and days out", async () => {
    const done = (car: string, out: string, back: string | null) =>
      book(db, shop, out, back ?? "2030-01-01T08:00+08", { vehicle_id: car, status: back ? "completed" : "active", picked_up_at: out, returned_at: back });
    const first = await done(shop.car, "2026-05-31T00:00+08", "2026-06-03T00:00+08"); // 2 of its 3 days are in June
    await done(shop.car, "2026-06-10T00:00+08", "2026-06-11T12:00+08");
    await book(db, shop, "2026-06-20T00:00+08", "2026-06-25T00:00+08"); // never picked up
    await db.query("update vehicles set created_at = '2026-06-21T00:00+08' where id = $1", [shop.car2]);
    await done(shop.car2, "2026-06-26T00:00+08", null);
    await pay(first, "balance", 4500, "2026-06-03T00:00+08");
    await pay(first, "refund", 500, "2026-06-04T00:00+08");
    await pay(first, "deposit", 2000, "2026-06-01T00:00+08");
    const [one, two] = [shop.car, shop.car2].map((id) => ({ id }));
    const report = await ask("report_cars");
    const of = ({ id }: { id: string }) => {
      const { earned, trips, days_out, days } = report.find((row) => row.car === id);
      return [earned, trips, days_out, days].map(Number);
    };
    expect(report).toHaveLength(2);
    expect(of(one)).toEqual([4000, 1, 3.5, 30]);
    expect(of(two)).toEqual([0, 1, 5, 10]);
  });

  test("a car counts until it was archived, and not before it was added", async () => {
    await db.query("update vehicles set archived_at = '2026-06-11T00:00+08' where id = $1", [shop.car]);
    await db.query("update vehicles set created_at = $2 where id = $1", [shop.car2, july]);
    const report = await ask("report_cars");
    expect(report.map((row) => [row.car, Number(row.days)])).toEqual([[shop.car, 10]]);
    expect((await ask("report_cars", shop.owner, may, june)).map((row) => row.car)).toEqual([shop.car]);
  });

  test("deposits", async () => {
    const back = { status: "completed", returned_at: "2026-06-12T08:00+08", deposit_returned_at: "2026-06-12T08:00+08" };
    const kept = await book(db, shop, "2026-06-10T08:00+08", "2026-06-12T08:00+08", { ...back, deposit_kept: 800, deposit_kept_reason: "Scratch" });
    await pay(kept, "deposit", 3000, "2026-06-10T08:00+08");
    await pay(kept, "deposit_refund", 2200, "2026-06-12T08:00+08");
    const still = await book(db, shop, "2026-05-20T08:00+08", "2026-05-21T08:00+08", { status: "completed" });
    await pay(still, "deposit", 1000, "2026-05-20T08:00+08");
    const numbers = async (...when: string[]) =>
      Object.values((await ask("report_deposits", shop.owner, ...(when as [string, string])))[0]).map(Number);
    expect(await numbers(june, july)).toEqual([3000, 2200, 800, 1000, 1]);
    expect(await numbers(may, june)).toEqual([1000, 0, 0, 1000, 1]);
  });

  test("the plan decides, also for a locked shop and a trial", async () => {
    const has = async () => [(await ask("report_cars")).length > 0, (await ask("report_deposits")).length === 1];
    for (const plan of ["starter", "growth"] as const) {
      await setPlan(plan);
      expect(await has(), plan).toEqual([false, false]);
      expect(await months(), plan).toHaveLength(12);
    }
    for (const [plan, status] of [["business", "trial"], ["business", "active"], ["premium", "locked"]] as const) {
      await setPlan(plan, shop, status);
      expect(await has(), `${plan} ${status}`).toEqual([true, true]);
    }
  });

  test("admins see them too, other shops and visitors don't", async () => {
    await book(db, shop, "2026-06-10T08:00+08", "2026-06-12T08:00+08", { created_at: "2026-06-05T08:00+08" });
    expect(await months(shop.admin)).toHaveLength(12);
    expect(await ask("report_cars", shop.admin)).toHaveLength(2);
    expect(await months(other.owner)).toEqual([]);
    for (const name of ["report_bookings", "report_cars", "report_deposits"]) {
      expect(await ask(name, other.owner), name).toEqual([]);
      expect(await refused(() => as(null, () => db.query(`select * from ${name}($1, $2, $3)`, [shop.business, june, july]))), name).toMatch(/permission denied/);
    }
  });
});

test("a plan can't be changed from the website", async () => {
  for (const sql of ["update plans set features = '{\"multi_branch\": true}'", "update subscriptions set plan_id = 'premium'"])
    expect(await refused(() => as(shop.owner, () => db.query(sql)))).toMatch(/permission denied/);
});
