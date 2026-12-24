// Checks the rules inside the database itself. Needs "npm run db:start".
// Everything runs in a transaction that is undone, so no data is left behind.
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";

const url = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const db = new Client({ connectionString: url });

type Shop = { owner: string; admin: string; business: string; car: string; car2: string };

async function makeShop(c: Client, slug: string): Promise<Shop> {
  const [owner, admin, business, car, car2] = Array.from({ length: 5 }, () => randomUUID());
  for (const id of [owner, admin])
    await c.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@test.local`]);
  await c.query("insert into businesses (id, name, slug) values ($1, 'Test shop', $2)", [business, slug]);
  await c.query("insert into memberships values ($1, $3, 'owner'), ($2, $3, 'admin')", [owner, admin, business]);
  for (const id of [car, car2])
    await c.query(
      `insert into vehicles (id, business_id, name_model, category, transmission, seats, fuel_type, self_drive_rate)
       values ($1, $2, 'Toyota Vios', 'sedan', 'automatic', 5, 'gasoline', 1500)`,
      [id, business],
    );
  return { owner, admin, business, car, car2 };
}

let phone = 9170000000;
const book = (c: Client, shop: Shop, from: string, to: string, more: Record<string, unknown> = {}) => {
  const row: Record<string, unknown> = {
    id: randomUUID(),
    code: randomUUID(),
    business_id: shop.business,
    vehicle_id: shop.car,
    customer_name: "Renter",
    customer_phone: `0${phone++}`,
    drive_option: "self_drive",
    trip_scope: "in_town",
    pickup_at: from,
    return_at: to,
    total_days: 1,
    base_rent_total: 1500,
    grand_total: 1500,
    status: "confirmed",
    ...more,
  };
  const keys = Object.keys(row);
  return c
    .query(
      `insert into bookings (${keys}) values (${keys.map((_, i) => `$${i + 1}`)}) returning id`,
      Object.values(row),
    )
    .then((r) => r.rows[0].id as string);
};
const block = (c: Client, shop: Shop, from: string, to: string) =>
  c.query(
    "insert into date_blocks (business_id, vehicle_id, start_at, end_at, reason) values ($1, $2, $3, $4, 'maintenance')",
    [shop.business, shop.car, from, to],
  );

/** Runs something that must fail and lets the transaction go on. */
async function refused(run: () => Promise<unknown>) {
  await db.query("savepoint s");
  const error = await run().then(
    () => null,
    (e) => e,
  );
  await db.query("rollback to savepoint s");
  return error?.constraint ?? error?.message ?? null;
}

async function as<T>(user: string | null, run: () => Promise<T>) {
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify(user ? { sub: user, role: "authenticated" } : { role: "anon" }),
  ]);
  await db.query(`set local role ${user ? "authenticated" : "anon"}`);
  const result = await run(); // if this is refused, "refused" also puts the role back
  await db.query("reset role");
  return result;
}
const count = async (table: string) => Number((await db.query(`select count(*) from ${table}`)).rows[0].count);

beforeAll(() => db.connect());
afterAll(() => db.end());
beforeEach(() => db.query("begin"));
afterEach(() => db.query("rollback"));

describe("no double-booking", () => {
  let shop: Shop;
  beforeEach(async () => {
    shop = await makeShop(db, "test-one");
    await book(db, shop, "2027-01-10 08:00+08", "2027-01-12 08:00+08");
  });

  test.each([
    ["the same dates", "2027-01-10 08:00+08", "2027-01-12 08:00+08"],
    ["dates that start inside", "2027-01-11 08:00+08", "2027-01-15 08:00+08"],
    ["dates that end inside", "2027-01-08 08:00+08", "2027-01-10 09:00+08"],
    ["dates around it", "2027-01-01 08:00+08", "2027-01-30 08:00+08"],
  ])("refuses %s", async (_, from, to) => {
    expect(await refused(() => book(db, shop, from, to))).toBe("vehicle_already_taken");
    expect(await refused(() => block(db, shop, from, to))).toBe("vehicle_already_taken");
  });

  test("allows a pickup at the exact return time", async () => {
    await book(db, shop, "2027-01-12 08:00+08", "2027-01-13 08:00+08");
    await book(db, shop, "2027-01-09 08:00+08", "2027-01-10 08:00+08");
  });

  test("allows another car on the same dates", () =>
    book(db, shop, "2027-01-10 08:00+08", "2027-01-12 08:00+08", { vehicle_id: shop.car2 }));

  test("a date block also blocks bookings", async () => {
    await block(db, shop, "2027-02-01 00:00+08", "2027-02-03 00:00+08");
    expect(await refused(() => book(db, shop, "2027-02-02 08:00+08", "2027-02-04 08:00+08"))).toBe(
      "vehicle_already_taken",
    );
  });

  test.each(["held", "payment_submitted", "confirmed", "active"])("%s keeps the car taken", async (status) => {
    await book(db, shop, "2027-03-01 08:00+08", "2027-03-02 08:00+08", { status, hold_expires_at: "2027-02-01" });
    expect(await refused(() => book(db, shop, "2027-03-01 08:00+08", "2027-03-02 08:00+08"))).toBe(
      "vehicle_already_taken",
    );
  });

  test.each(["completed", "cancelled", "expired"])("%s frees the car", async (status) => {
    const id = await book(db, shop, "2027-03-01 08:00+08", "2027-03-02 08:00+08");
    await db.query("update bookings set status = $1 where id = $2", [status, id]);
    await book(db, shop, "2027-03-01 08:00+08", "2027-03-02 08:00+08");
    // and it can't come back once someone else has the dates
    expect(await refused(() => db.query("update bookings set status = 'confirmed' where id = $1", [id]))).toBe(
      "vehicle_already_taken",
    );
  });

  test("moving a booking onto taken dates is refused", async () => {
    const id = await book(db, shop, "2027-04-01 08:00+08", "2027-04-02 08:00+08");
    expect(
      await refused(() =>
        db.query("update bookings set pickup_at = '2027-01-11', return_at = '2027-01-13' where id = $1", [id]),
      ),
    ).toBe("vehicle_already_taken");
  });

  test("one unpaid hold per phone number", async () => {
    const hold = { status: "held", hold_expires_at: "2027-04-01", customer_phone: "09171234567" };
    await book(db, shop, "2027-05-01 08:00+08", "2027-05-02 08:00+08", hold);
    expect(await refused(() => book(db, shop, "2027-06-01 08:00+08", "2027-06-02 08:00+08", hold))).toBe(
      "bookings_one_hold_per_phone",
    );
  });
});

test("two people booking at the same moment: only one gets the car", async () => {
  const [a, b] = [new Client({ connectionString: url }), new Client({ connectionString: url })];
  await Promise.all([a.connect(), b.connect()]);
  const shop = await makeShop(a, `race-${randomUUID().slice(0, 8)}`);
  try {
    const results = await Promise.allSettled(
      [a, b].map((c) => book(c, shop, "2027-01-10 08:00+08", "2027-01-12 08:00+08")),
    );
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await a.query("select 1 from bookings where business_id = $1", [shop.business])).toHaveProperty("rowCount", 1);
  } finally {
    await a.query("delete from bookings where business_id = $1", [shop.business]);
    await a.query("delete from businesses where id = $1", [shop.business]);
    await a.query("delete from auth.users where id = any($1)", [[shop.owner, shop.admin]]);
    await Promise.all([a.end(), b.end()]);
  }
});

describe("each shop only sees its own data", () => {
  const tables = ["businesses", "branches", "memberships", "subscriptions", "vehicles", "bookings", "payments", "date_blocks"];
  let one: Shop;

  beforeEach(async () => {
    one = await makeShop(db, "test-one");
    const two = await makeShop(db, "test-two");
    for (const shop of [one, two]) {
      const id = await book(db, shop, "2027-01-10 08:00+08", "2027-01-12 08:00+08");
      await block(db, shop, "2027-02-10 08:00+08", "2027-02-12 08:00+08");
      await db.query("insert into payments (booking_id, type, method, amount) values ($1, 'balance', 'cash', 100)", [id]);
      await db.query("insert into branches (business_id, name) values ($1, 'Main')", [shop.business]);
      const { rows } = await db.query(
        "insert into subscriptions (business_id, plan_id, trial_ends_at) values ($1, 'business', now()) returning id",
        [shop.business],
      );
      await db.query(
        "insert into invoices (business_id, subscription_id, amount, description) values ($1, $2, 499, 'Starter')",
        [shop.business, rows[0].id],
      );
      for (const bucket of ["renter-ids", "receipts"])
        await db.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, `${shop.business}/a.jpg`]);
    }
  });

  test.each(tables)("%s", async (table) => {
    const column = table === "businesses" ? "id" : table === "payments" ? "null" : "business_id";
    const { rows } = await as(one.admin, () => db.query(`select ${column} as shop from ${table}`));
    expect(rows.length).toBe({ memberships: 2, vehicles: 2 }[table] ?? 1);
    if (column !== "null") expect(rows.every((r) => r.shop === one.business)).toBe(true);
  });

  test("invoices: only the owner of the shop", async () => {
    expect(await as(one.owner, () => count("invoices"))).toBe(1);
    expect(await as(one.admin, () => count("invoices"))).toBe(0);
  });

  test("IDs and receipts: only the shop's team", async () => {
    const { rows } = await as(one.admin, () => db.query("select name from storage.objects"));
    expect(rows).toEqual([{ name: `${one.business}/a.jpg` }, { name: `${one.business}/a.jpg` }]);
    const none = await as(null, () => db.query("select name from storage.objects"));
    expect(none.rows).toEqual([]);
  });

  test("a stranger with an account sees nothing", async () => {
    for (const table of [...tables, "invoices"]) expect(await as(randomUUID(), () => count(table))).toBe(0);
  });

  test("a visitor without an account can only read the plans", async () => {
    for (const table of [...tables, "invoices"])
      expect(await refused(() => as(null, () => count(table)))).toContain("permission denied");
    expect(await as(null, () => count("plans"))).toBe(4);
  });

  test("nobody can write directly yet", async () => {
    for (const sql of [
      "update businesses set name = 'Hacked'",
      "delete from bookings",
      "update subscriptions set plan_id = 'premium'",
      `insert into memberships values ('${one.admin}', '${one.business}', 'owner')`,
    ])
      expect(await refused(() => as(one.owner, () => db.query(sql)))).toContain("permission denied");
  });

  test("a booking can't use another shop's car", async () => {
    const two = (await db.query("select id, business_id from vehicles where business_id <> $1", [one.business])).rows[0];
    expect(
      await refused(() => book(db, one, "2027-08-01 08:00+08", "2027-08-02 08:00+08", { vehicle_id: two.id })),
    ).toBe("bookings_business_id_vehicle_id_fkey");
  });
});

test("every table has Row Level Security", async () => {
  const { rows } = await db.query(
    `select n.nspname || '.' || c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ('public', 'private') and c.relkind in ('r', 'p') and not c.relrowsecurity`,
  );
  expect(rows).toEqual([]);
});

test("plans match the price list", async () => {
  const { rows } = await db.query(
    "select id, vehicle_limit, price_monthly::int m, price_annual::int y, max_admin_users u from plans order by price_monthly",
  );
  expect(rows).toEqual([
    { id: "starter", vehicle_limit: 3, m: 499, y: 4990, u: 1 },
    { id: "growth", vehicle_limit: 8, m: 999, y: 9990, u: 2 },
    { id: "business", vehicle_limit: 15, m: 1799, y: 17990, u: 5 },
    { id: "premium", vehicle_limit: null, m: 3499, y: 34990, u: null },
  ]);
});

test("a shop link can't take over one of our own pages", async () => {
  for (const slug of ["login", "dashboard", "reset-password", "Bad Slug", "a"])
    expect(await refused(() => db.query("insert into businesses (name, slug) values ('Shop', $1)", [slug]))).toMatch(
      /businesses_slug_check/,
    );
});
