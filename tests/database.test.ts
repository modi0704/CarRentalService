// Checks the rules inside the database itself. Needs "npm run db:start".
// Everything runs in a transaction that is undone, so no data is left behind.
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { quote } from "@/lib/booking/trip";

const url = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const db = new Client({ connectionString: url });

type Shop = { owner: string; admin: string; business: string; car: string; car2: string };

async function makeShop(c: Client, slug: string): Promise<Shop> {
  const [owner, admin, business, car, car2] = Array.from({ length: 5 }, () => randomUUID());
  for (const id of [owner, admin])
    await c.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@test.local`]);
  await c.query("insert into businesses (id, name, slug) values ($1, 'Test shop', $2)", [business, slug]);
  await c.query("insert into memberships values ($1, $3, 'owner'), ($2, $3, 'admin')", [owner, admin, business]);
  await c.query("insert into subscriptions (business_id, plan_id, trial_ends_at) values ($1, 'business', now())", [business]);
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
      const { rows } = await db.query("select id from subscriptions where business_id = $1", [shop.business]);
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

  test("bookings, plans and roles can't be written directly", async () => {
    for (const sql of [
      "delete from bookings",
      "delete from businesses",
      "update subscriptions set plan_id = 'premium'",
      "update businesses set brand_color = '#000000'",
      "update memberships set role = 'owner'",
      `insert into memberships values ('${one.admin}', '${one.business}', 'owner')`,
      `insert into invites (business_id, email) values ('${one.business}', 'x@test.local')`,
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

describe("shop sign-up, settings and team", () => {
  const person = async (email = `${randomUUID()}@test.local`, confirmed = true) => {
    const id = randomUUID();
    await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1, $2, $3)", [
      id,
      email,
      confirmed ? new Date() : null,
    ]);
    return id;
  };
  const create = (user: string | null, slug: string) =>
    as(user, () => db.query("select create_shop(' Test Shop ', $1, 'Cotabato City') as id", [slug])).then(
      (r) => r.rows[0].id as string,
    );
  const invite = (user: string, email: string) => as(user, () => db.query("select invite_admin($1)", [email]));
  const invites = (user: string) =>
    as(user, () => db.query("select * from my_invites()")).then((r) => r.rows as { id: string; shop_name: string }[]);
  const accept = (user: string, id: string) => as(user, () => db.query("select accept_invite($1)", [id]));
  const setPlan = (shop: string, plan: string, status = "active") =>
    db.query("update subscriptions set plan_id = $2, status = $3 where business_id = $1", [shop, plan, status]);

  let owner: string;
  let shop: string;
  beforeEach(async () => {
    owner = await person();
    shop = await create(owner, "test-new");
  });

  test("a new shop starts a 14-day trial with Business limits", async () => {
    const { rows } = await as(owner, () =>
      db.query(
        `select b.name, s.plan_id, s.status, m.role, extract(day from s.trial_ends_at - now())::int as days
         from businesses b join subscriptions s on s.business_id = b.id join memberships m on m.business_id = b.id`,
      ),
    );
    expect(rows).toEqual([{ name: "Test Shop", plan_id: "business", status: "trial", role: "owner", days: 14 }]);
  });

  test("one shop per person, one shop per link, and only when logged in", async () => {
    expect(await refused(() => create(owner, "test-other"))).toBe("already_has_shop");
    const other = await person();
    expect(await refused(() => create(other, "test-new"))).toBe("businesses_slug_key");
    expect(await refused(() => create(other, "join"))).toBe("businesses_slug_check_own_pages");
    expect(await refused(() => create(null, "test-other"))).toContain("permission denied");
  });

  test("only the owner changes the shop, and only while it isn't locked", async () => {
    const admin = await person("admin@test.local");
    await invite(owner, "admin@test.local");
    await accept(admin, (await invites(admin))[0].id);
    const rename = (user: string) =>
      as(user, () => db.query("update businesses set name = 'New name' where id = $1", [shop])).then((r) => r.rowCount);

    expect(await rename(admin)).toBe(0);
    expect(await rename(await person())).toBe(0);
    expect(await rename(owner)).toBe(1);
    for (const status of ["locked", "cancelled"]) {
      await setPlan(shop, "business", status);
      expect(await rename(owner)).toBe(0);
    }
  });

  test.each([
    ["messenger_link", "messenger_url = 'https://evil.example/m.me/shop'"],
    ["messenger_link", "messenger_url = 'javascript:alert(1)'"],
    ["gcash_mobile", "gcash_name = 'Ana', gcash_number = '12345'"],
    ["gcash_complete", "gcash_number = '09171234567'"],
    ["bank_complete", "bank_name = 'BDO'"],
    ["logo_is_own_file", "logo_url = 'https://evil.example/a.png'"],
    ["businesses_check", "reservation_fee_type = 'percent', reservation_fee_value = 101"],
    ["businesses_check1", "cancel_rule = 'refundable_before'"],
  ])("%s refuses %s", async (rule, change) => {
    expect(await refused(() => as(owner, () => db.query(`update businesses set ${change}`)))).toBe(rule);
  });

  test("shop pictures: only the owner, only in the shop's own folder", async () => {
    const add = (user: string, folder: string) =>
      as(user, () =>
        db.query("insert into storage.objects (bucket_id, name) values ('shop-assets', $1)", [`${folder}/a.png`]),
      );
    await add(owner, shop);
    expect(await refused(() => add(owner, randomUUID()))).toContain("row-level security");
    const stranger = await person();
    expect(await refused(() => add(stranger, shop))).toContain("row-level security");
  });

  test("an invite only works for the confirmed owner of that email", async () => {
    await invite(owner, " Ana@Test.local ");
    const stranger = await person();
    const unconfirmed = await person("ana@test.local", false);
    expect(await invites(stranger)).toEqual([]);
    expect(await invites(unconfirmed)).toEqual([]);
    const { rows } = await db.query("select id from invites where business_id = $1", [shop]);
    for (const user of [stranger, unconfirmed])
      expect(await refused(() => accept(user, rows[0].id))).toBe("invite_gone");

    await db.query("update auth.users set email_confirmed_at = now() where id = $1", [unconfirmed]);
    expect(await invites(unconfirmed)).toEqual([{ id: rows[0].id, shop_name: "Test Shop" }]);
    await accept(unconfirmed, rows[0].id);
    const team = await as(unconfirmed, () => db.query("select user_id, role from my_team()"));
    expect(team.rows).toEqual([
      { user_id: owner, role: "owner" },
      { user_id: unconfirmed, role: "admin" },
    ]);
    expect(await refused(() => accept(unconfirmed, rows[0].id))).toBe("already_has_shop");
    expect((await as(stranger, () => db.query("select * from my_team()"))).rows).toEqual([]);
  });

  test("the plan limits the team, waiting invites included", async () => {
    for (const n of [1, 2, 3, 4]) await invite(owner, `a${n}@test.local`);
    expect(await refused(() => invite(owner, "a5@test.local"))).toBe("team_full");
    expect(await refused(() => invite(owner, "a1@test.local"))).toBe("already_invited");

    await as(owner, () => db.query("delete from invites where email = 'a4@test.local'"));
    await invite(owner, "a5@test.local");

    // moved to a smaller plan before the invite was accepted
    await setPlan(shop, "starter");
    const late = await person("a1@test.local");
    expect(await refused(async () => accept(late, (await invites(late))[0].id))).toBe("team_full");
    await setPlan(shop, "premium");
    for (const n of [6, 7, 8]) await invite(owner, `a${n}@test.local`);
  });

  test("admins can't invite, remove people or see invites; owners can't be removed", async () => {
    const admin = await person("admin@test.local");
    await invite(owner, "admin@test.local");
    await accept(admin, (await invites(admin))[0].id);
    await invite(owner, "next@test.local");

    expect(await refused(() => invite(admin, "x@test.local"))).toBe("not_allowed");
    expect(await as(admin, () => count("invites"))).toBe(0);
    const remove = (by: string, who: string) =>
      as(by, () => db.query("delete from memberships where user_id = $1", [who])).then((r) => r.rowCount);
    expect(await remove(admin, owner)).toBe(0);
    expect(await remove(admin, admin)).toBe(0);
    expect(await remove(owner, owner)).toBe(0);
    expect(await remove(owner, admin)).toBe(1);
    expect(await as(admin, () => count("businesses"))).toBe(0);
  });
});

test("two people joining the last place at the same moment: only one gets in", async () => {
  const clients = [0, 1].map(() => new Client({ connectionString: url }));
  await Promise.all(clients.map((c) => c.connect()));
  const people = [randomUUID(), randomUUID(), randomUUID()];
  const shop = randomUUID();
  const [a] = clients;
  try {
    for (const id of people)
      await a.query("insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())", [id, `${id}@test.local`]);
    await a.query("insert into businesses (id, name, slug) values ($1, 'Race', $2)", [shop, `race-${shop.slice(0, 8)}`]);
    await a.query("insert into memberships values ($1, $2, 'owner')", [people[0], shop]);
    // Growth: 2 people. The owner is one, so one place is left for two invites.
    await a.query("insert into subscriptions (business_id, plan_id, status) values ($1, 'growth', 'active')", [shop]);
    await a.query("insert into invites (business_id, email) values ($1, $2), ($1, $3)", [
      shop,
      ...people.slice(1).map((id) => `${id}@test.local`),
    ]);
    const { rows } = await a.query("select id, email from invites where business_id = $1", [shop]);
    const results = await Promise.allSettled(
      clients.map(async (c, i) => {
        await c.query("begin");
        await c.query("select set_config('request.jwt.claims', $1, true)", [
          JSON.stringify({ sub: people[i + 1], role: "authenticated" }),
        ]);
        await c.query("set local role authenticated");
        const mine = rows.find((r) => r.email === `${people[i + 1]}@test.local`);
        return c.query("select accept_invite($1)", [mine.id]).then(
          () => c.query("commit"),
          async (e) => {
            await c.query("rollback");
            throw e;
          },
        );
      }),
    );
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { message: "team_full" } });
  } finally {
    await a.query("delete from businesses where id = $1", [shop]);
    await a.query("delete from auth.users where id = any($1)", [people]);
    await Promise.all(clients.map((c) => c.end()));
  }
});

describe("cars", () => {
  let one: Shop;
  let two: Shop;
  beforeEach(async () => {
    one = await makeShop(db, "test-one");
    two = await makeShop(db, "test-two");
  });

  const values = "'Toyota Wigo', 'hatchback', 'manual', 5, 'gasoline', 1200";
  const columns = "business_id, name_model, category, transmission, seats, fuel_type, self_drive_rate";
  /** Adds cars the way the website does, all at once. */
  const add = (user: string | null, shop: string, howMany = 1) =>
    as(user, () =>
      db.query(
        `insert into vehicles (${columns}) select $1::uuid, ${values} from generate_series(1, $2::int) returning id`,
        [shop, howMany],
      ),
    ).then((r) => r.rows.map((row) => row.id as string));
  const change = (user: string, car: string, changes: string) =>
    as(user, () => db.query(`update vehicles set ${changes} where id = $1`, [car])).then((r) => r.rowCount);
  const plan = (id: string, extra = 0, status = "active") =>
    db.query("update subscriptions set plan_id = $2, extra_vehicles = $3, status = $4 where business_id = $1", [
      one.business,
      id,
      extra,
      status,
    ]);

  test.each([
    ["starter", 0, 3],
    ["starter", 2, 5],
    ["growth", 0, 8],
    ["business", 0, 15],
    ["business", 1, 16],
  ])("%s with %i extra: %i cars, not one more", async (id, extra, limit) => {
    await plan(id, extra);
    expect(await refused(() => add(one.owner, one.business, limit - 1))).toBe("car_limit"); // the shop already has 2
    await add(one.owner, one.business, limit - 2);
    expect(await refused(() => add(one.owner, one.business))).toBe("car_limit");
    expect(await refused(() => add(one.admin, one.business))).toBe("car_limit");
    await add(two.owner, two.business); // another shop isn't affected
  });

  test("premium has no limit", async () => {
    await plan("premium");
    await add(one.owner, one.business, 60);
  });

  test("Maintenance and Hidden count, archived doesn't, and bringing a car back is checked", async () => {
    await plan("starter");
    const [third] = await add(one.owner, one.business);
    await change(one.owner, one.car, "status = 'maintenance'");
    await change(one.owner, one.car2, "status = 'hidden'");
    expect(await refused(() => add(one.owner, one.business))).toBe("car_limit");

    expect(await change(one.admin, third, "archived_at = now()")).toBe(1);
    const [fourth] = await add(one.owner, one.business);
    expect(await refused(() => change(one.owner, third, "archived_at = null"))).toBe("car_limit");
    await change(one.owner, fourth, "archived_at = now()");
    expect(await change(one.owner, third, "archived_at = null")).toBe(1);
  });

  test("a full shop can still edit its cars", async () => {
    await plan("starter", 0);
    await add(one.owner, one.business);
    expect(await change(one.owner, one.car, "self_drive_rate = 1800, name_model = 'Toyota Vios 2024'")).toBe(1);
  });

  test("only the shop's own team, and only while it isn't locked", async () => {
    expect(await change(one.admin, one.car, "seats = 4")).toBe(1);
    expect(await change(one.owner, two.car, "seats = 4")).toBe(0);
    expect(await refused(() => add(one.owner, two.business))).toContain("row-level security");
    expect(await refused(() => add(randomUUID(), one.business))).toContain("row-level security");
    expect(await refused(() => add(null, one.business))).toContain("permission denied");
    for (const sql of [
      `delete from vehicles where id = '${one.car}'`,
      `update vehicles set business_id = '${two.business}' where id = '${one.car}'`,
      "update subscriptions set extra_vehicles = 99",
    ])
      expect(await refused(() => as(one.owner, () => db.query(sql)))).toContain("permission denied");
    for (const status of ["locked", "cancelled"]) {
      await plan("business", 0, status);
      expect(await change(one.owner, one.car, "seats = 6")).toBe(0);
      expect(await refused(() => add(one.owner, one.business))).toContain("row-level security");
    }
  });

  test("a full shop doesn't tell strangers that it is full", async () => {
    await plan("starter");
    await add(one.owner, one.business);
    expect(await refused(() => add(two.owner, one.business))).toContain("row-level security");
  });

  test.each(["held", "payment_submitted", "confirmed", "active"])("a car with a %s booking can't be archived", async (status) => {
    const id = await book(db, one, "2027-03-01 08:00+08", "2027-03-02 08:00+08", { status, hold_expires_at: "2027-02-01" });
    expect(await refused(() => change(one.owner, one.car, "archived_at = now()"))).toBe("car_has_bookings");
    await db.query("update bookings set status = 'completed' where id = $1", [id]);
    expect(await change(one.owner, one.car, "archived_at = now()")).toBe(1);
  });

  test("an archived car can't be booked or blocked", async () => {
    await change(one.owner, one.car, "archived_at = now()");
    expect(await refused(() => book(db, one, "2027-03-01 08:00+08", "2027-03-02 08:00+08"))).toBe("car_archived");
    expect(await refused(() => block(db, one, "2027-03-01 08:00+08", "2027-03-02 08:00+08"))).toBe("car_archived");
  });

  test("one plate, one car", async () => {
    await change(one.owner, one.car, "plate_number = 'NBC 1234'");
    expect(await refused(() => change(one.owner, one.car2, "plate_number = 'NBC1234'"))).toBe("vehicles_plate");
    await change(two.owner, two.car, "plate_number = 'NBC 1234'"); // another shop's list is its own
    await change(one.owner, one.car, "archived_at = now()");
    await change(one.owner, one.car2, "plate_number = 'NBC1234'");
    expect(await refused(() => change(one.owner, one.car, "archived_at = null"))).toBe("vehicles_plate");
  });

  test.each([
    ["vehicles_check", "self_drive_rate = null"],
    ["sensible_prices", "self_drive_rate = 0"],
    ["sensible_prices", "with_driver_rate = 100001"],
    ["car_plate", "plate_number = 'nbc 1234'"],
    ["car_notes", "features_notes = repeat('a', 501)"],
    ["vehicles_seats_check", "seats = 0"],
    ["vehicles_category_check", "category = 'boat'"],
    ["car_photos_are_own_files", "photo_paths = '{https://evil.example/a.png}'"],
    ["car_photos_are_own_files", "photo_paths = array[null]::text[]"],
  ])("%s refuses %s", async (rule, changes) => {
    expect(await refused(() => change(one.owner, one.car, changes))).toBe(rule);
  });

  test("photos: add, choose the main one, remove, at most 6, only own files", async () => {
    const photo = (n: number, shop = one) => `${shop.business}/photo-${n}.jpg`;
    const run = (what: string, path: string, user: string | null = one.admin, car = one.car) =>
      as(user, () => db.query(`select ${what}_car_photo($1, $2) as photos`, [car, path])).then((r) => r.rows[0]?.photos);
    for (const n of [1, 2, 3]) await run("add", photo(n));
    expect(await run("make_main", photo(3))).toEqual([photo(3), photo(1), photo(2)]);
    expect(await run("make_main", photo(9))).toBeUndefined();
    expect(await run("remove", photo(1))).toEqual([photo(3), photo(2)]);
    expect(await refused(() => run("add", photo(1, two)))).toBe("car_photos_are_own_files");
    expect(await run("add", photo(4), two.owner)).toBeUndefined();
    for (const n of [4, 5, 6, 7]) await run("add", photo(n));
    expect(await refused(() => run("add", photo(8)))).toBe("car_photo_count");
    expect(await refused(() => run("add", photo(8), null))).toContain("permission denied");
  });

  test("photo files: only the team, only in the shop's own folder", async () => {
    const upload = (user: string, folder: string) =>
      as(user, () =>
        db.query("insert into storage.objects (bucket_id, name) values ('vehicle-photos', $1)", [`${folder}/a.jpg`]),
      );
    await upload(one.admin, one.business);
    expect(await refused(() => upload(one.owner, two.business))).toContain("row-level security");
    expect(await refused(() => upload(randomUUID(), one.business))).toContain("row-level security");
  });
});

/** Runs both at the same moment, each on its own connection, and saves the results. */
async function race(first: string, second: string) {
  const clients = [0, 1].map(() => new Client({ connectionString: url }));
  await Promise.all(clients.map((c) => c.connect()));
  try {
    return await Promise.allSettled([first, second].map((sql, i) => clients[i].query(sql)));
  } finally {
    await Promise.all(clients.map((c) => c.end()));
  }
}
async function withSavedShop(run: (c: Client, shop: Shop) => Promise<void>) {
  const c = new Client({ connectionString: url });
  await c.connect();
  const shop = await makeShop(c, `race-${randomUUID().slice(0, 8)}`);
  try {
    await run(c, shop);
  } finally {
    await c.query("delete from businesses where id = $1", [shop.business]);
    await c.query("delete from auth.users where id = any($1)", [[shop.owner, shop.admin]]);
    await c.end();
  }
}
const reasons = (results: PromiseSettledResult<unknown>[]) =>
  results.flatMap((r) => (r.status === "rejected" ? [r.reason.message] : []));

test("two people adding the last car at the same moment: only one gets it", () =>
  withSavedShop(async (c, shop) => {
    await c.query("update subscriptions set plan_id = 'starter' where business_id = $1", [shop.business]); // 2 of 3 used
    const add = `insert into vehicles (business_id, name_model, category, transmission, seats, fuel_type, self_drive_rate)
                 values ('${shop.business}', 'Toyota Wigo', 'hatchback', 'manual', 5, 'gasoline', 1200)`;
    for (let i = 0; i < 10; i++) {
      expect(reasons(await race(add, add))).toEqual(["car_limit"]);
      await c.query("delete from vehicles where business_id = $1 and name_model = 'Toyota Wigo'", [shop.business]);
    }
  }));

test("a car booked and archived at the same moment: only one of them happens", () =>
  withSavedShop(async (c, shop) => {
    for (let i = 0; i < 10; i++) {
      const results = await race(
        `insert into bookings (code, business_id, vehicle_id, customer_name, customer_phone, drive_option, trip_scope,
                               pickup_at, return_at, total_days, base_rent_total, grand_total, status)
         values ('${randomUUID()}', '${shop.business}', '${shop.car}', 'Renter', '09170000000', 'self_drive', 'in_town',
                 '2027-05-01', '2027-05-02', 1, 1500, 1500, 'confirmed')`,
        `update vehicles set archived_at = now() where id = '${shop.car}'`,
      );
      expect(["car_archived", "car_has_bookings"]).toContain(reasons(results)[0]);
      expect(reasons(results)).toHaveLength(1);
      await c.query("delete from bookings where business_id = $1", [shop.business]);
      await c.query("update vehicles set archived_at = null where id = $1", [shop.car]);
    }
  }));

// Renters, who have no account -------------------------------------------------

type Reserve = {
  shop: string; car: string; from: string; to: string; drive: string; trip: string;
  going: string | null; name: string; phone: string; contact: string | null;
};
const reserveSql = "select * from reserve_car($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)";
const reserveValues = (shop: Shop, slug: string, more: Partial<Reserve> = {}) => {
  const r: Reserve = {
    shop: slug, car: shop.car, from: "2027-01-10 08:00+08", to: "2027-01-12 08:00+08", drive: "self_drive",
    trip: "in_town", going: "Davao City", name: "Maria Santos", phone: "09171234567", contact: null, ...more,
  };
  return [r.shop, r.car, r.from, r.to, r.drive, r.trip, r.going, r.name, r.phone, r.contact];
};

describe("the booking page", () => {
  let one: Shop;
  beforeEach(async () => {
    one = await makeShop(db, "test-one");
    await db.query("update subscriptions set trial_ends_at = now() + interval '14 days'");
  });
  const visitor = async (sql: string, values: unknown[] = []) => (await as(null, () => db.query(sql, values))).rows;
  const reserve = async (more: Partial<Reserve> = {}) => {
    const [made] = await visitor(reserveSql, reserveValues(one, "test-one", more));
    const { rows } = await db.query("select * from bookings where code = $1", [made.booking_code]);
    return { ...rows[0], made };
  };
  const cars = () => visitor("select * from shop_cars('test-one')");
  const change = (sql: string) => db.query(`update businesses set ${sql} where id = $1`, [one.business]);
  const changeCar = (sql: string, id = one.car) => db.query(`update vehicles set ${sql} where id = $1`, [id]);
  const status = (value: string) =>
    db.query("update subscriptions set status = $1 where business_id = $2", [value, one.business]);

  test("shows only what renters may see", async () => {
    await change("gcash_name = 'Ana Cruz', gcash_number = '09170000001', messenger_url = 'https://m.me/ana'");
    await changeCar("plate_number = 'NBC 1863'");
    const [page] = await visitor("select * from shop_page('test-one')");
    expect(page).toMatchObject({ name: "Test shop", messenger_url: "https://m.me/ana", takes_bookings: true });
    const shown = JSON.stringify([page, await cars()]);
    for (const secret of ["Ana Cruz", "09170000001", "NBC", "1863", one.owner, "plate_number", "business_id"])
      expect(shown).not.toContain(secret);
    expect(shown).toContain('"plate_ending":"863"');
    expect(await visitor("select * from shop_page('no-such-shop')")).toEqual([]);
  });

  test("the plate ending only shows when there are two of the same car", async () => {
    await changeCar("plate_number = 'NBC 1863', name_model = 'Toyota Vios 2023'");
    expect((await cars()).map((c) => c.plate_ending)).toEqual([null, null]);
  });

  test("hidden and archived cars don't show, cars in maintenance do", async () => {
    await changeCar("status = 'hidden'");
    await changeCar("status = 'maintenance'", one.car2);
    expect(await cars()).toMatchObject([{ id: one.car2, in_maintenance: true }]);
    await changeCar("archived_at = now()", one.car2);
    expect(await cars()).toEqual([]);
    for (const car of [one.car, one.car2]) expect(await refused(() => reserve({ car }))).toBe("car_gone");
  });

  test("busy times are joined and don't say why", async () => {
    await book(db, one, "2027-01-10 08:00+08", "2027-01-12 08:00+08", { customer_name: "Secret Renter" });
    await block(db, one, "2027-01-12 08:00+08", "2027-01-13 08:00+08");
    await book(db, one, "2027-01-20 08:00+08", "2027-01-21 08:00+08");
    await book(db, one, "2020-01-20 08:00+08", "2020-01-21 08:00+08"); // long over
    const [car, other] = (await cars()).sort((a, b) => b.busy_from.length - a.busy_from.length);
    expect(car.busy_from).toEqual([new Date("2027-01-10T08:00+08:00"), new Date("2027-01-20T08:00+08:00")]);
    expect(car.busy_until).toEqual([new Date("2027-01-13T08:00+08:00"), new Date("2027-01-21T08:00+08:00")]);
    expect(other.busy_from).toEqual([]);
    expect(JSON.stringify(car)).not.toContain("Secret");
  });

  test("reserving holds the car, with the price from the database", async () => {
    await change("usual_deposit = 3000");
    await changeCar("self_drive_rate = 1500, with_driver_rate = 2500, out_of_town_surcharge = 300");
    const booking = await reserve({ trip: "out_of_town", contact: "maria@test.local" });
    expect(booking).toMatchObject({
      status: "held", total_days: 2, base_rent_total: "3000.00", surcharge_total: "600.00", grand_total: "3600.00",
      security_deposit: "3000.00", reservation_fee: "500.00", customer_social_or_email: "maria@test.local",
    });
    expect(booking.code).toMatch(/^RK-20\d\d-\d{4}$/);
    expect(booking.id_photo_path).toBe(booking.made.id_photo);
    expect(booking.id_photo_path.startsWith(`${one.business}/`)).toBe(true);
    expect((await cars()).filter((c) => c.busy_from.length)).toHaveLength(1);
    expect(await refused(() => reserve({ phone: "09170000009" }))).toBe("car_taken");
    // touching times are fine
    await reserve({ phone: "09170000009", from: "2027-01-12 08:00+08", to: "2027-01-13 08:00+08" });
  });

  test.each([
    ["1 hour", "2027-01-10 09:00+08", 1],
    ["exactly 24 hours", "2027-01-11 08:00+08", 1],
    ["24 and a half hours", "2027-01-11 08:30+08", 2],
    ["90 days", "2027-04-10 08:00+08", 90],
  ])("%s is paid as whole days", async (_, to, days) => {
    expect(await reserve({ to })).toMatchObject({ total_days: days, base_rent_total: `${days * 1500}.00` });
  });

  test("the driver price is used for trips with a driver, and only if the car has one", async () => {
    expect(await refused(() => reserve({ drive: "with_driver" }))).toBe("car_gone");
    await changeCar("with_driver_rate = 2500, self_drive_rate = null");
    expect(await reserve({ drive: "with_driver" })).toMatchObject({ base_rent_total: "5000.00" });
    expect(await refused(() => reserve({ phone: "09170000009", from: "2027-02-01", to: "2027-02-02" }))).toBe("car_gone");
  });

  test("the reservation fee is never more than the total", async () => {
    await change("reservation_fee_value = 5000");
    expect(await reserve()).toMatchObject({ reservation_fee: "3000.00" });
    await change("reservation_fee_type = 'percent', reservation_fee_value = 15");
    expect(await reserve({ phone: "09170000009", from: "2027-02-01", to: "2027-02-02" })).toMatchObject({
      reservation_fee: "225.00",
    });
  });

  test("the price on the page is the price in the database", async () => {
    await change("usual_deposit = 1");
    const rates = { self_drive_rate: 1499, with_driver_rate: 2751, out_of_town_surcharge: 333, security_deposit: 2000 };
    await changeCar(Object.entries(rates).map(([key, value]) => `${key} = ${value}`).join());
    for (const fee of [["fixed", 500], ["fixed", 90000], ["percent", 1], ["percent", 15], ["percent", 33], ["percent", 100]] as const)
      for (const drive of ["self_drive", "with_driver"] as const)
        for (const scope of ["in_town", "out_of_town"] as const)
          for (const back of ["2027-01-10T08:30", "2027-01-11T08:00", "2027-01-11T08:30", "2027-01-24T20:00"]) {
            await change(`reservation_fee_type = '${fee[0]}', reservation_fee_value = ${fee[1]}`);
            const made = await reserve({ to: `${back}+08:00`, drive, trip: scope });
            const shown = quote(rates, { reservation_fee_type: fee[0], reservation_fee_value: fee[1] }, {
              pickup: "2027-01-10T08:00", back, drive, scope,
            });
            expect({
              days: made.total_days, rent: +made.base_rent_total, outOfTown: +made.surcharge_total, total: +made.grand_total,
              payNow: +made.reservation_fee, payLater: made.grand_total - made.reservation_fee, deposit: +made.security_deposit,
            }).toEqual(shown);
            await db.query("delete from bookings");
          }
  });

  test("the time to pay ends 1 hour before pickup at the latest", async () => {
    const minutes = async (pickup: string, phone: string) => {
      const { rows } = await db.query(`select now() + interval '${pickup}' as from, now() + interval '3 days' as to`);
      const { hold_expires_at } = await reserve({ ...rows[0], phone });
      const { rows: left } = await db.query("select extract(epoch from $1::timestamptz - now()) / 60 as m", [hold_expires_at]);
      await db.query("delete from bookings");
      return Math.round(left[0].m);
    };
    expect(await minutes("2 days", "09170000001")).toBe(12 * 60);
    expect(await minutes("13 hours", "09170000002")).toBe(12 * 60);
    expect(await minutes("5 hours", "09170000003")).toBe(4 * 60);
    expect(await minutes("2 hours 1 second", "09170000004")).toBe(60);
  });

  test("dates that make no sense are refused", async () => {
    const { rows } = await db.query(
      "select now() + interval '119 minutes' as soon, now() - interval '1 day' as past, now() + interval '366 days' as far, now() + interval '368 days' as farther",
    );
    const { soon, past, far, farther } = rows[0];
    expect(await refused(() => reserve({ from: soon }))).toBe("too_soon");
    expect(await refused(() => reserve({ from: past }))).toBe("too_soon");
    expect(await refused(() => reserve({ from: far, to: farther }))).toBe("bad_dates");
    expect(await refused(() => reserve({ to: "2027-01-10 08:00+08" }))).toBe("bad_dates");
    expect(await refused(() => reserve({ to: "2027-04-10 09:00+08" }))).toBe("bad_dates");
  });

  test("names, numbers and places that can't be right are refused", async () => {
    expect(await refused(() => reserve({ name: " " }))).toBe("booking_name");
    expect(await refused(() => reserve({ phone: "12345" }))).toBe("booking_mobile");
    expect(await refused(() => reserve({ going: "x" }))).toBe("booking_destination");
    expect(await refused(() => reserve({ contact: "x".repeat(121) }))).toBe("booking_contact");
  });

  test("one unpaid booking per mobile number, until its time runs out", async () => {
    const first = await reserve();
    const again = { from: "2027-02-01", to: "2027-02-02", car: one.car2 };
    expect(await refused(() => reserve(again))).toBe("phone_has_booking");
    await db.query("update bookings set hold_expires_at = now() where id = $1", [first.id]);
    await reserve(again);
    expect((await db.query("select status from bookings where id = $1", [first.id])).rows[0].status).toBe("expired");
  });

  test("an unpaid booking whose time ran out frees the car right away", async () => {
    const first = await reserve();
    await db.query("update bookings set hold_expires_at = now() where id = $1", [first.id]);
    expect((await cars()).every((c) => !c.busy_from.length)).toBe(true);
    await reserve({ phone: "09170000009" });
  });

  test("locked shops take no bookings, cancelled shops are gone", async () => {
    await status("past_due");
    expect(await visitor("select takes_bookings from shop_page('test-one')")).toEqual([{ takes_bookings: true }]);
    await status("locked");
    expect(await visitor("select takes_bookings from shop_page('test-one')")).toEqual([{ takes_bookings: false }]);
    expect(await cars()).toEqual([]);
    expect(await refused(() => reserve())).toBe("shop_closed");
    await status("cancelled");
    expect(await visitor("select * from shop_page('test-one')")).toEqual([]);
    expect(await refused(() => reserve())).toBe("shop_closed");
  });

  test("a car of another shop can't be reserved through this one", async () => {
    const two = await makeShop(db, "test-two");
    expect(await refused(() => reserve({ car: two.car }))).toBe("car_gone");
  });

  test("the ID photo: one file, right after reserving, and never readable for renters", async () => {
    const { id, made } = await reserve();
    const upload = (name: string, bucket = "renter-ids") =>
      visitor("insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, name]);
    expect(await refused(() => upload(`${one.business}/other.jpg`))).toContain("row-level security");
    expect(await refused(() => upload(made.id_photo, "receipts"))).toContain("row-level security");
    await upload(made.id_photo);
    expect(await refused(() => upload(made.id_photo))).not.toBeNull(); // can't be replaced
    expect(await visitor("select name from storage.objects")).toEqual([]);
    expect((await as(one.admin, () => db.query("select name from storage.objects"))).rows).toEqual([{ name: made.id_photo }]);
    const other = await makeShop(db, "test-two");
    expect((await as(other.owner, () => db.query("select name from storage.objects"))).rows).toEqual([]);
    // the booking is complete now, so it can't be undone
    await visitor("select undo_reservation($1)", [made.id_photo]);
    expect((await db.query("select 1 from bookings where id = $1", [id])).rowCount).toBe(1);
  });

  test("without the photo the booking can be undone, but only for 10 minutes", async () => {
    const { id, made } = await reserve();
    const left = async () => (await db.query("select 1 from bookings where id = $1", [id])).rowCount;
    await visitor("select undo_reservation('guess.jpg')");
    await db.query("update bookings set created_at = now() - interval '11 minutes'");
    await visitor("select undo_reservation($1)", [made.id_photo]);
    expect(await left()).toBe(1);
    expect(
      await refused(() => visitor("insert into storage.objects (bucket_id, name) values ('renter-ids', $1)", [made.id_photo])),
    ).toContain("row-level security");
    await db.query("update bookings set created_at = now()");
    await visitor("select undo_reservation($1)", [made.id_photo]);
    expect(await left()).toBe(0);
    expect((await cars()).every((c) => !c.busy_from.length)).toBe(true);
  });

  test("a booking opens only with its number and mobile number together", async () => {
    const { code, id, made } = await reserve();
    const open = async (shop: string, number: string, mobile: string) =>
      (await visitor("select open_booking($1, $2, $3) as key", [shop, number, mobile]))[0].key;
    const look = (shop: string, key: string) => visitor("select * from my_booking($1, $2)", [shop, key]);
    expect(await open("test-one", code, "09171234567")).toBe(made.key);
    const [found] = await look("test-one", made.key);
    expect(found).toMatchObject({ code, status: "held", name_model: "Toyota Vios", grand_total: "3000.00" });
    for (const secret of ["id_photo_path", "customer_name", "admin_notes", "renter_key"])
      expect(found).not.toHaveProperty(secret);
    await makeShop(db, "test-two");
    expect(await open("test-one", code, "09170000009")).toBeNull();
    expect(await open("test-one", "RK-2026-0000", "09171234567")).toBeNull();
    expect(await open("test-two", code, "09171234567")).toBeNull();
    expect(await look("test-two", made.key)).toEqual([]);
    expect(await look("test-one", randomUUID())).toEqual([]);
    await db.query("update bookings set hold_expires_at = now() where id = $1", [id]);
    expect(await look("test-one", made.key)).toMatchObject([{ status: "expired", pay_to: [] }]);
  });

  test("booking numbers can't be guessed: 10 wrong tries per hour", async () => {
    const { code } = await reserve();
    const open = (number: string, mobile = "09171234567") =>
      visitor("select open_booking('test-one', $1, $2) as key", [number, mobile]);
    for (let i = 0; i < 10; i++) expect(await open("RK-2026-0000")).toEqual([{ key: null }]);
    expect(await refused(() => open(code))).toBe("too_many_tries");
    expect(await open(code, "09170000009")).toEqual([{ key: null }]); // other numbers aren't affected
    await db.query("update private.wrong_lookups set tried_at = tried_at - interval '1 hour'");
    expect((await open(code))[0].key).not.toBeNull();
  });

  test("the deposit: the shop's usual amount, or the car's own, or none", async () => {
    const shown = async () => (await cars()).find((c) => c.id === one.car).security_deposit;
    expect(+(await shown())).toBe(0);
    await changeCar("security_deposit = 5000");
    expect(+(await shown())).toBe(0); // this shop doesn't ask for deposits
    await change("usual_deposit = 3000");
    expect(+(await shown())).toBe(5000);
    await changeCar("security_deposit = null");
    expect(+(await shown())).toBe(3000);
    expect((await reserve()).security_deposit).toBe("3000.00");
    await changeCar("security_deposit = 0", one.car2);
    expect((await reserve({ car: one.car2, phone: "09170000002" })).security_deposit).toBe("0.00");
    expect(await refused(() => change("usual_deposit = 0"))).toContain("usual_deposit");
    const set = (user: string) => as(user, () => db.query("update businesses set usual_deposit = 2000")).then((r) => r.rowCount);
    expect(await set(one.admin)).toBe(0);
    expect(await set(one.owner)).toBe(1);
  });

  // Payments ---------------------------------------------------------------------

  const row = async (id: string) => (await db.query("select * from bookings where id = $1", [id])).rows[0];
  const pays = async (id: string) =>
    (await db.query("select type, method, amount::float from payments where booking_id = $1 order by created_at, type", [id])).rows;
  const mine = async (key: string) => (await visitor("select * from my_booking('test-one', $1)", [key]))[0];
  const start = async (key: string, how = "gcash") => (await visitor("select start_receipt($1, $2) as file", [key, how]))[0].file;
  const upload = (name: string, bucket = "receipts") =>
    visitor("insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, name]);
  const finish = (key: string) => visitor("select finish_receipt($1)", [key]);
  const drop = (key: string) => visitor("select cancel_my_booking($1)", [key]);
  /** Reserves and sends a receipt. */
  const submitted = async (more: Partial<Reserve> = {}) => {
    const booking = await reserve(more);
    await upload(await start(booking.made.key));
    await finish(booking.made.key);
    return booking;
  };
  const call = (sql: string, values: unknown[], user = one.admin) => as(user, () => db.query(`select ${sql}`, values));
  const check = (id: string, arrived: boolean, how: string | null = null, user = one.admin) =>
    call("check_fee($1, $2, $3, $4)", [id, arrived, how, arrived ? null : "It didn't arrive"], user);
  const record = (id: string, kind: string, amount: number, user = one.admin) =>
    call("record_payment($1, $2, 'cash', $3)", [id, kind, amount], user);
  const giveBack = (id: string, kept = 0, why: string | null = null) =>
    call("return_deposit($1, 'cash', $2, $3)", [id, kept, why]);
  const confirmed = async (more: Partial<Reserve> = {}) => {
    const booking = await submitted(more);
    await check(booking.id, true);
    return booking;
  };
  const freeCars = async () => (await cars()).filter((c) => !c.busy_from.length).length;

  test("where to pay only shows with an unpaid booking", async () => {
    const { made, id } = await reserve();
    expect((await mine(made.key)).pay_to).toEqual([]);
    await change("gcash_name = 'Ana Cruz', gcash_number = '09170000001', bank_name = 'BDO', bank_account_name = 'Ana Cruz', bank_account_number = '1234567890'");
    expect((await mine(made.key)).pay_to).toEqual([
      { method: "gcash", bank: null, name: "Ana Cruz", number: "09170000001", qr: null },
      { method: "bank", bank: "BDO", name: "Ana Cruz", number: "1234567890", qr: null },
    ]);
    await status("locked"); // it couldn't confirm the payment
    expect((await mine(made.key)).pay_to).toEqual([]);
    await status("active");
    await db.query("update bookings set status = 'confirmed' where id = $1", [id]);
    expect((await mine(made.key)).pay_to).toEqual([]);
  });

  test("a receipt stops the timer, and the shop confirms", async () => {
    const { id, made } = await reserve();
    expect(await refused(() => finish(made.key))).toBe("no_receipt");
    const file = await start(made.key);
    expect(file.startsWith(`${one.business}/`)).toBe(true);
    expect(await refused(() => finish(made.key))).toBe("no_receipt"); // the file isn't there yet
    expect(await refused(() => upload(`${one.business}/other.jpg`))).toContain("row-level security");
    expect(await refused(() => upload(file, "renter-ids"))).toContain("row-level security");
    await upload(file);
    expect(await visitor("select name from storage.objects")).toEqual([]);
    await finish(made.key);
    await finish(made.key); // a second tap changes nothing
    expect(await row(id)).toMatchObject({ status: "payment_submitted", paid_with: "gcash", receipt_photo_path: file });
    await db.query("update bookings set hold_expires_at = now() - interval '1 day' where id = $1", [id]);
    await db.query("select private.expire_holds()");
    expect((await row(id)).status).toBe("payment_submitted");
    expect(await refused(() => start(made.key))).toBe("already_done");

    await check(id, true);
    expect((await row(id)).status).toBe("confirmed");
    expect(await pays(id)).toEqual([{ type: "reservation_fee", method: "gcash", amount: 500 }]);
    expect(await refused(() => check(id, true))).toBe("already_done");
    expect((await mine(made.key)).payments).toMatchObject([{ type: "reservation_fee", amount: 500 }]);
  });

  test("an old upload address stops working when a new one is asked for", async () => {
    const { made } = await reserve();
    const first = await start(made.key);
    const second = await start(made.key);
    expect(await refused(() => upload(first))).toContain("row-level security");
    await upload(second);
    await finish(made.key);
    expect(await refused(() => upload(second))).not.toBeNull();
  });

  test("starting to send in time is in time, but only once", async () => {
    const { id, made } = await reserve();
    const left = () => db.query("select hold_expires_at - now() as t from bookings where id = $1", [id]).then((r) => r.rows[0].t);
    const hurry = () => db.query("update bookings set hold_expires_at = now() + interval '5 seconds' where id = $1", [id]);
    await hurry();
    await start(made.key);
    expect(await left()).toMatchObject({ minutes: 3 });
    await hurry();
    await start(made.key);
    expect(await left()).toMatchObject({ seconds: 5 });
    await db.query("update bookings set hold_expires_at = now() where id = $1", [id]);
    expect(await refused(() => start(made.key))).toBe("time_ran_out");
    expect(await refused(() => finish(made.key))).toBe("time_ran_out");
  });

  test("the timer job ends unpaid bookings and frees the car", async () => {
    const { rows } = await db.query("select schedule, command from cron.job where jobname = 'expire-unpaid-bookings' and active");
    expect(rows).toEqual([{ schedule: "*/5 * * * *", command: "select private.expire_holds()" }]);
    const late = await reserve();
    const early = await reserve({ car: one.car2, phone: "09170000002" });
    await db.query("update bookings set hold_expires_at = now() where id = $1", [late.id]);
    await db.query("select private.expire_holds()");
    expect((await row(late.id)).status).toBe("expired");
    expect((await row(early.id)).status).toBe("held");
    expect((await db.query("select 1 from private.vehicle_busy where booking_id = $1", [late.id])).rowCount).toBe(0);
    expect(await refused(() => drop(late.made.key))).toBe("already_done");
  });

  test("a rejected receipt cancels the booking and frees the car", async () => {
    const { id, made } = await submitted();
    expect(await freeCars()).toBe(1);
    await check(id, false);
    expect(await row(id)).toMatchObject({ status: "cancelled", cancelled_by: "shop", cancelled_reason: "It didn't arrive", refund_due: "0.00" });
    expect(await pays(id)).toEqual([]);
    expect(await freeCars()).toBe(2);
    expect(await mine(made.key)).toMatchObject({ status: "cancelled", cancelled_reason: "It didn't arrive" });
    expect(await refused(() => check(id, true))).toBe("already_done");
  });

  test("paid another way: the shop can confirm without a receipt, also a bit late", async () => {
    const held = await reserve();
    expect(await refused(() => check(held.id, false))).toBe("already_done"); // nothing to reject
    expect(await refused(() => check(held.id, true))).toBe("bad_method");
    await check(held.id, true, "cash");
    expect(await pays(held.id)).toEqual([{ type: "reservation_fee", method: "cash", amount: 500 }]);

    const late = await reserve({ car: one.car2, phone: "09170000002" });
    await db.query("update bookings set status = 'expired' where id = $1", [late.id]);
    await check(late.id, true, "gcash");
    expect((await row(late.id)).status).toBe("confirmed");
  });

  test("a late payment can't take the car from someone else", async () => {
    const late = await reserve();
    await db.query("update bookings set status = 'expired' where id = $1", [late.id]);
    const other = await reserve({ phone: "09170000002" });
    expect(await refused(() => check(late.id, true, "gcash"))).toBe("car_taken");
    expect((await row(late.id)).status).toBe("expired");
    // an unpaid booking whose own time ran out doesn't stand in the way
    await db.query("update bookings set hold_expires_at = now() where id = $1", [other.id]);
    await check(late.id, true, "gcash");
    expect((await row(other.id)).status).toBe("expired");
  });

  test.each([
    ["no refund rule", "cancel_rule = 'non_refundable', cancel_hours = null", 0],
    ["in time", "cancel_rule = 'refundable_before', cancel_hours = 24", 500],
  ])("a renter cancels a confirmed booking: %s", async (_, rule, due) => {
    await change(rule);
    const { id, made } = await confirmed();
    await drop(made.key);
    await drop(made.key);
    expect(await row(id)).toMatchObject({ status: "cancelled", cancelled_by: "renter", refund_due: due.toFixed(2) });
    expect(await freeCars()).toBe(2);
    if (!due) return expect(await refused(() => record(id, "refund", 1))).toBe("already_done");
    expect(await refused(() => record(id, "refund", 501))).toBe("too_much");
    await record(id, "refund", 500);
    expect(await refused(() => record(id, "refund", 500))).toBe("already_done");
  });

  test("the refund rule of the day of booking counts, and it ends in time", async () => {
    await change("cancel_rule = 'refundable_before', cancel_hours = 24");
    const { id, made } = await confirmed();
    expect((await row(id)).refund_until).toEqual(new Date("2027-01-09T08:00+08:00"));
    await change("cancel_rule = 'non_refundable', cancel_hours = null");
    expect((await row(id)).refund_until).not.toBeNull();
    await db.query("update bookings set refund_until = now() - interval '1 minute' where id = $1", [id]);
    await drop(made.key);
    expect((await row(id)).refund_due).toBe("0.00");
  });

  test("after pickup time a renter can't cancel online", async () => {
    const { id, made } = await confirmed();
    await db.query("update bookings set pickup_at = now() where id = $1", [id]);
    expect(await refused(() => drop(made.key))).toBe("too_late");
  });

  test("cancelled before the shop checked the receipt: it's still checked, then refunded", async () => {
    await change("cancel_rule = 'refundable_before', cancel_hours = 24");
    const first = await submitted();
    await drop(first.made.key);
    expect(await refused(() => record(first.id, "refund", 500))).toBe("already_done"); // check first
    await check(first.id, true);
    expect(await row(first.id)).toMatchObject({ status: "cancelled", cancelled_by: "renter", refund_due: "500.00" });
    await record(first.id, "refund", 500);
    expect((await pays(first.id)).map((p) => p.type).sort()).toEqual(["refund", "reservation_fee"]);

    const second = await submitted();
    await drop(second.made.key);
    await check(second.id, false);
    expect(await row(second.id)).toMatchObject({ status: "cancelled", cancelled_by: "renter", cancelled_reason: null, refund_due: "0.00" });
  });

  test("the shop cancels: the fee goes back or stays, the rest always goes back", async () => {
    const cancel = (id: string, fee: boolean) => call("cancel_booking($1, 'The car broke down', $2)", [id, fee]);
    const first = await confirmed();
    await record(first.id, "balance", 1000);
    await cancel(first.id, false);
    expect(await row(first.id)).toMatchObject({ status: "cancelled", cancelled_by: "shop", refund_due: "1000.00" });
    const second = await confirmed();
    await cancel(second.id, true);
    expect((await row(second.id)).refund_due).toBe("500.00");
    expect(await refused(() => cancel(second.id, true))).toBe("already_done");
    const unpaid = await reserve({ car: one.car2, phone: "09170000002" });
    await cancel(unpaid.id, true);
    expect((await row(unpaid.id)).refund_due).toBe("0.00");
    const checking = await submitted({ car: one.car2, phone: "09170000003" });
    expect(await refused(() => cancel(checking.id, true))).toBe("already_done"); // first check the receipt
  });

  test("payments never go over what is open, and mistakes can be undone", async () => {
    const { id } = await confirmed(); // 3,000 in total, 500 paid
    expect(await refused(() => record(id, "balance", 2501))).toBe("too_much");
    expect(await refused(() => record(id, "balance", -5))).toBe("too_much");
    await record(id, "balance", 1500);
    await record(id, "balance", 1000);
    expect(await refused(() => record(id, "balance", 1))).toBe("already_done");
    expect(await refused(() => record(id, "deposit", 1))).toBe("already_done"); // no deposit on this booking
    for (const kind of ["reservation_fee", "deposit_refund"]) expect(await refused(() => record(id, kind, 1))).toBe("already_done");
    const { rows } = await db.query("select id, type, recorded_by from payments where booking_id = $1", [id]);
    expect(rows.every((p) => p.recorded_by === one.admin)).toBe(true);
    const undo = (type: string) => call("undo_payment($1)", [rows.find((p) => p.type === type).id]);
    await undo("balance");
    expect(await refused(() => undo("balance"))).toBe("not_found");
    expect(await refused(() => undo("reservation_fee"))).toBe("already_done");
    expect((await pays(id)).length).toBe(2);
  });

  test("the deposit: received, then returned in full or partly kept with a reason", async () => {
    await change("usual_deposit = 3000");
    const { id, made } = await confirmed();
    expect(await refused(() => giveBack(id))).toBe("already_done");
    await record(id, "deposit", 3000);
    expect(await refused(() => record(id, "deposit", 3000))).toBe("already_done");
    expect(await refused(() => giveBack(id, 3001, "Scratch"))).toBe("too_much");
    expect(await refused(() => giveBack(id, 500))).toContain("reason");
    await giveBack(id, 500, "Scratch on the rear bumper");
    expect(await refused(() => giveBack(id))).toBe("already_done");
    expect(await mine(made.key)).toMatchObject({ deposit_kept: "500.00", deposit_kept_reason: "Scratch on the rear bumper" });
    expect(await pays(id)).toContainEqual({ type: "deposit_refund", method: "cash", amount: 2500 });

    await call("undo_deposit_return($1)", [id]);
    expect(await row(id)).toMatchObject({ deposit_kept: "0.00", deposit_kept_reason: null, deposit_returned_at: null });
    await giveBack(id, 3000, "Lost the car key"); // all of it: nothing to send
    expect((await pays(id)).filter((p) => p.type === "deposit_refund")).toEqual([]);
    await call("undo_deposit_return($1)", [id]);
    await giveBack(id);
    expect(await pays(id)).toContainEqual({ type: "deposit_refund", method: "cash", amount: 3000 });
    expect((await row(id)).deposit_kept).toBe("0.00");
  });

  test("only the shop's own team handles bookings, and not while the shop is locked", async () => {
    const two = await makeShop(db, "test-two");
    const { id, made } = await submitted();
    const tries = (user: string) => [
      () => check(id, true, null, user),
      () => call("cancel_booking($1, 'Because', true)", [id], user),
      () => record(id, "balance", 100, user),
      () => call("return_deposit($1, 'cash')", [id], user),
      () => call("undo_deposit_return($1)", [id], user),
    ];
    for (const go of [...tries(two.owner), ...tries(randomUUID())]) expect(await refused(go)).toBe("not_found");
    await status("locked");
    for (const go of tries(one.owner)) expect(await refused(go)).toBe("shop_locked");
    expect((await mine(made.key)).status).toBe("payment_submitted"); // the renter still sees the booking
    expect((await as(two.owner, () => db.query("select name from storage.objects"))).rows).toEqual([]);
    expect((await as(one.admin, () => db.query("select name from storage.objects"))).rowCount).toBe(1);
    for (const sql of ["check_fee($1, true)", "cancel_booking($1, 'Because', true)", "undo_payment($1)"])
      expect(await refused(() => visitor(`select ${sql}`, [id]))).toContain("permission denied");
    expect(await refused(() => visitor("select private.expire_holds()"))).toContain("permission denied");
  });

  // Pickup, return and blocked dates ---------------------------------------------

  /** The amounts that the shop sees on its screen. */
  const due = async (id: string) =>
    (
      await db.query(
        `select grand_total - private.paid(id, 'reservation_fee') - private.paid(id, 'balance') as rent,
           case when deposit_returned_at is null then security_deposit - private.paid(id, 'deposit') else 0 end as deposit,
           case when deposit_returned_at is null then private.paid(id, 'deposit') else 0 end as in_hand
         from bookings where id = $1`,
        [id],
      )
    ).rows[0] as { rent: string; deposit: string; in_hand: string };
  const trip = async (id: string, paid: string | null = null, deposit: string | null = null, user = one.admin) => {
    const seen = await due(id);
    return call("start_trip($1, $2, $3, $4, $5)", [id, paid, seen.rent, deposit, seen.deposit], user);
  };
  type Back = { paid?: string; deposit?: string; kept?: number; why?: string };
  const back = async (id: string, { paid, deposit, kept = 0, why }: Back = {}, user = one.admin) => {
    const seen = await due(id);
    return call("end_trip($1, $2, $3, $4, $5, $6, $7)", [id, paid, seen.rent, deposit, seen.in_hand, kept, why], user);
  };
  const undo = (id: string, was: string, user = one.admin) => call("undo_trip_step($1, $2)", [id, was], user);
  const closed = (from: string, until: string, car = one.car, user = one.admin, why = "maintenance", note: string | null = null) =>
    call("block_dates($1, $2, $3, $4, $5)", [car, from, until, why, note], user).then((r) => r.rows[0].block_dates as string);
  const open = async (user = one.admin) =>
    (await as(user, () => db.query("select code from open_matters($1)", [one.business]))).rows.map((r) => r.code);
  const at = async (sql: string) => (await db.query(`select (now() + interval '${sql}') as t`)).rows[0].t as string;

  test("a trip from pickup to return, with all the money", async () => {
    await change("usual_deposit = 3000");
    const { id, code } = await confirmed();
    await trip(id, "cash", "gcash");
    expect(await row(id)).toMatchObject({ status: "active", returned_at: null });
    expect((await row(id)).picked_up_at).not.toBeNull();
    expect(await pays(id)).toEqual(expect.arrayContaining([
      { type: "balance", method: "cash", amount: 2500 },
      { type: "deposit", method: "gcash", amount: 3000 },
    ]));
    expect(await refused(() => trip(id, "cash", "gcash"))).toBe("already_done"); // a double tap
    await back(id, { deposit: "gcash", kept: 500, why: "Scratch on the door" });
    expect(await row(id)).toMatchObject({ status: "completed", deposit_kept: "500.00", deposit_kept_reason: "Scratch on the door" });
    expect(await pays(id)).toHaveLength(4);
    expect(await refused(() => back(id))).toBe("already_done");
    expect(await freeCars()).toBe(2); // back early, so other renters can book it right away
    expect(await open()).not.toContain(code);
  });

  test("money that isn't there yet stays open, also after the trip", async () => {
    await change("usual_deposit = 3000");
    const { id, code } = await confirmed();
    await trip(id);
    expect(await pays(id)).toHaveLength(1);
    expect(await open()).toEqual([]);
    await record(id, "deposit", 3000);
    await back(id);
    expect(await open()).toEqual([code]); // the deposit and the rest of the rent
    await giveBack(id);
    expect(await open()).toEqual([code]);
    await record(id, "balance", 2500);
    expect(await open()).toEqual([]);
    expect(await refused(() => record(id, "deposit", 100))).toBe("already_done");
  });

  test("only a confirmed booking can start, and only a trip can end", async () => {
    const waiting = await reserve();
    expect(await refused(() => trip(waiting.id))).toBe("already_done");
    expect(await refused(() => back(waiting.id))).toBe("already_done");
    await submitted({ phone: "09170000002", car: one.car2 }).then(async ({ id }) => {
      expect(await refused(() => trip(id))).toBe("already_done");
      await check(id, true);
      expect(await refused(() => back(id))).toBe("already_done");
      expect(await refused(() => trip(id, "gateway"))).toBe("bad_method");
      await trip(id);
      expect(await refused(() => call("cancel_booking($1, 'Because', true)", [id]))).toBe("already_done");
    });
  });

  test("an early pickup needs a free car", async () => {
    const mineFirst = await confirmed({ from: await at("5 days"), to: await at("6 days") });
    const other = await confirmed({ from: await at("2 days"), to: await at("3 days"), phone: "09170000002" });
    expect(await refused(() => trip(mineFirst.id))).toBe("car_taken");
    await trip(other.id);
    await back(other.id);
    await trip(mineFirst.id);
    const [soon, later] = [await at("1 hour"), await at("2 hours")];
    expect(await refused(() => closed(soon, later))).toBe("car_taken"); // busy from now on
  });

  test("one car can't be on two trips", async () => {
    const late = await book(db, one, await at("-3 days"), await at("-1 hour"));
    const next = await book(db, one, await at("-10 minutes"), await at("1 day"));
    await trip(late);
    expect(await refused(() => trip(next))).toBe("car_is_out");
    await back(late);
    await trip(next);
    expect(await refused(() => undo(late, "completed"))).toBe("car_is_out");
  });

  test("a wrong tap on pickup or return can be undone", async () => {
    const { id } = await confirmed();
    await trip(id, "cash");
    await undo(id, "active");
    expect(await row(id)).toMatchObject({ status: "confirmed", picked_up_at: null });
    expect(await pays(id)).toHaveLength(2); // payments stay
    expect(await refused(() => undo(id, "active"))).toBe("already_done");
    await trip(id);
    await back(id);
    await undo(id, "completed");
    expect(await row(id)).toMatchObject({ status: "active", returned_at: null });
    await back(id);
    await reserve({ phone: "09170000002" }); // someone else took the car in the meantime
    expect(await refused(() => undo(id, "completed"))).toBe("car_taken");
    expect(await refused(() => undo(id, "confirmed"))).toBe("already_done");
  });

  test("a car that isn't back on time can't be booked for the next day", async () => {
    const id = await book(db, one, await at("-3 days"), await at("-1 hour"));
    const soon = { from: await at("3 hours"), to: await at("5 hours") };
    const busy = async () => (await cars()).find((c) => c.id === one.car)!.busy_until.at(-1);
    await trip(id);
    expect(await busy()).toBeUndefined();
    await db.query("select private.keep_late_cars()");
    expect(await busy()).toEqual(await at("1 day"));
    expect(await refused(() => reserve(soon))).toBe("car_taken");
    await reserve({ from: await at("2 days"), to: await at("3 days") });
    await db.query("select private.keep_late_cars()");
    await back(id);
    await reserve({ ...soon, phone: "09170000002" });
  });

  test("nobody takes a late car before the job has seen it, also not after an undone return", async () => {
    const id = await book(db, one, await at("-3 days"), await at("-1 hour"));
    const [from, to] = [await at("3 hours"), await at("5 hours")];
    await trip(id);
    expect(await refused(() => reserve({ from, to }))).toBe("car_taken");
    expect(await refused(() => closed(from, to))).toBe("car_taken");
    await back(id);
    await undo(id, "completed");
    expect((await cars()).find((c) => c.id === one.car)!.busy_until.at(-1)).toEqual(await at("1 day"));
    expect(await refused(() => reserve({ from, to }))).toBe("car_taken");
    await reserve({ from: await at("2 days"), to: await at("3 days") });
  });

  test("undo needs to know which step, so an unpaid booking can't become a trip", async () => {
    const { id } = await reserve();
    expect(await refused(() => call("undo_trip_step($1, null)", [id]))).toBe("already_done");
    expect((await row(id)).status).toBe("held");
  });

  test("only the amount on the screen is recorded", async () => {
    await change("usual_deposit = 3000");
    const { id } = await confirmed();
    const go = (rent: number, deposit: number) => call("start_trip($1, 'cash', $2, 'cash', $3)", [id, rent, deposit]);
    expect(await refused(() => go(1500, 3000))).toBe("amount_changed"); // 2,500 is left
    expect(await refused(() => go(2500, 2000))).toBe("amount_changed");
    expect(await row(id)).toMatchObject({ status: "confirmed", picked_up_at: null });
    expect(await pays(id)).toHaveLength(1);
    await go(2500, 3000);
    const end = (deposit: number) => call("end_trip($1, null, null, 'cash', $2)", [id, deposit]);
    expect(await refused(() => end(1000))).toBe("amount_changed");
    expect((await row(id)).status).toBe("active");
    await end(3000);
    expect((await row(id)).status).toBe("completed");
  });

  test("a deposit also has to go back when the booking is cancelled", async () => {
    await change("usual_deposit = 3000");
    const { id, code } = await confirmed();
    await record(id, "deposit", 3000);
    await call("cancel_booking($1, 'Changed plans', false)", [id]);
    expect(await open()).toContain(code);
    await call("return_deposit($1, 'cash')", [id]);
    expect(await open()).not.toContain(code);
  });

  test("a late car is kept up to its next booking", async () => {
    const id = await book(db, one, await at("-3 days"), await at("-1 hour"));
    await book(db, one, await at("4 hours"), await at("2 days"));
    await trip(id);
    await db.query("select private.keep_late_cars()");
    await db.query("select private.keep_late_cars()");
    const { rows } = await db.query("select upper(during) as until from private.vehicle_busy where booking_id = $1", [id]);
    expect(rows[0].until).toEqual(await at("4 hours"));
  });

  test("blocked dates can't be booked, and booked dates can't be blocked", async () => {
    const id = await closed("2027-01-10 08:00+08", "2027-01-12 08:00+08", one.car, one.admin, "walk_in", " Mang Jose ");
    expect((await db.query("select reason, notes from date_blocks where id = $1", [id])).rows).toEqual([{ reason: "walk_in", notes: "Mang Jose" }]);
    expect(await refused(() => reserve())).toBe("car_taken");
    expect(await refused(() => closed("2027-01-11", "2027-01-15"))).toBe("car_taken");
    await reserve({ car: one.car2 });
    expect(await refused(() => closed("2027-01-11", "2027-01-15", one.car2))).toBe("car_taken");
    await call("unblock_dates($1)", [id]);
    expect(await refused(() => call("unblock_dates($1)", [id]))).toBe("already_done");
    await reserve({ phone: "09170000002" });
  });

  test("an unpaid booking whose time ran out doesn't stop a block", async () => {
    const { id } = await reserve();
    await db.query("update bookings set hold_expires_at = now() where id = $1", [id]);
    await closed("2027-01-10 08:00+08", "2027-01-12 08:00+08");
    expect((await row(id)).status).toBe("expired");
  });

  test("blocks that make no sense are refused", async () => {
    for (const [from, until] of [["2027-01-12", "2027-01-10"], ["2027-01-10", "2027-01-10"], ["2027-01-10", "2027-04-11"], ["2020-01-01", "2020-01-02"], ["2029-01-01", "2029-01-02"]])
      expect(await refused(() => closed(from, until))).toBe("bad_dates");
    expect(await refused(() => closed("2027-01-10", "2027-01-12", one.car, one.admin, "holiday"))).toBe("date_blocks_reason_check");
    expect(await refused(() => closed("2027-01-10", "2027-01-12", one.car, one.admin, "walk_in", "x".repeat(201)))).toBe("block_notes");
    await changeCar("archived_at = now()");
    expect(await refused(() => closed("2027-01-10", "2027-01-12"))).toBe("car_archived");
  });

  test("other shops can't touch or see trips, blocks and lists. A locked shop can only look", async () => {
    const two = await makeShop(db, "test-two");
    const { id } = await confirmed();
    const blocked = await closed("2027-03-10", "2027-03-12");
    const tries = (user: string) => [
      () => trip(id, null, null, user),
      () => back(id, {}, user),
      () => undo(id, "active", user),
      () => call("save_booking_note($1, 'Hi')", [id], user),
      () => closed("2027-02-10", "2027-02-12", one.car, user),
    ];
    const lists = async (user: string) => {
      const results = [];
      for (const sql of ["find_bookings($1)", "count_bookings($1)", "open_matters($1)", "monthly_income($1)"])
        results.push((await as(user, () => db.query(`select * from ${sql}`, [one.business]))).rowCount);
      return results;
    };
    for (const user of [two.owner, randomUUID()]) {
      for (const go of tries(user)) expect(await refused(go)).toBe("not_found");
      expect(await refused(() => call("unblock_dates($1)", [blocked], user))).toBe("already_done");
      expect(await lists(user)).toEqual([0, 0, 0, 0]);
    }
    expect((await db.query("select 1 from date_blocks where id = $1", [blocked])).rowCount).toBe(1);
    await status("locked");
    for (const go of [...tries(one.owner), () => call("unblock_dates($1)", [blocked], one.owner)])
      expect(await refused(go)).toBe("shop_locked");
    expect(await lists(one.owner)).toEqual([1, 1, 0, 2]);
    for (const sql of ["start_trip($1)", "end_trip($1)", "block_dates($1, now(), now(), 'walk_in')", "find_bookings($1)", "open_matters($1)", "monthly_income($1)"])
      expect(await refused(() => visitor(`select ${sql}`, [id]))).toContain("permission denied");
    expect(await refused(() => as(one.owner, () => db.query("delete from date_blocks")))).toContain("permission denied");
  });

  test("the team's note stays away from the renter", async () => {
    const { id, made } = await confirmed();
    await call("save_booking_note($1, ' Bring the spare key ')", [id]);
    expect((await row(id)).admin_notes).toBe("Bring the spare key");
    expect(JSON.stringify(await mine(made.key))).not.toContain("spare key");
    await call("save_booking_note($1, ' ')", [id]);
    expect((await row(id)).admin_notes).toBeNull();
    expect(await refused(() => call("save_booking_note($1, $2)", [id, "x".repeat(1001)]))).toBe("booking_notes");
  });

  test("the list finds bookings by name, number, code, car and plate", async () => {
    await changeCar("plate_number = 'NBC 1863', name_model = 'Toyota Vios 2023'");
    const maria = await confirmed({ name: "María Peña", phone: "09171234567" });
    const jun = await reserve({ name: "Jun Abad", phone: "09180000001", car: one.car2 });
    const find = async (typed = "", show: string | null = null) =>
      (await as(one.admin, () => db.query("select customer_name from find_bookings($1, $2, $3)", [one.business, show, typed]))).rows
        .map((r) => r.customer_name);
    for (const typed of ["maria", "pena MARIA", "PEÑA", "0917 123 4567", "0917-123", maria.code, maria.code.slice(-4), "nbc1863", "vios 2023", "  peña  ", "+639171234567", "+63 917 123 4567", "639171234567"])
      expect([typed, await find(typed)]).toEqual([typed, ["María Peña"]]);
    expect((await find("vios")).sort()).toEqual(["Jun Abad", "María Peña"]);
    expect(await find("maria abad")).toEqual([]);
    expect(await find("4567rk")).toEqual([]); // the end of the number and the start of the code
    expect(await find("%")).toHaveLength(2); // only signs: nothing to look for
    expect(await find("", "confirmed")).toEqual(["María Peña"]);
    expect(await find("jun", "confirmed")).toEqual([]);
    await db.query("update bookings set hold_expires_at = now() where id = $1", [jun.id]);
    expect(await find("", "held")).toEqual([]);
    expect(await find("", "expired")).toEqual(["Jun Abad"]);
    const { rows } = await as(one.admin, () => db.query("select * from count_bookings($1) order by status", [one.business]));
    expect(rows).toEqual([{ status: "confirmed", bookings: 1 }, { status: "expired", bookings: 1 }]);
  });

  test("the next pickup and the next return come first", async () => {
    await confirmed({ name: "Second", from: "2027-02-10", to: "2027-02-11" });
    await confirmed({ name: "First", phone: "09170000002" });
    const { rows } = await as(one.admin, () => db.query("select customer_name from find_bookings($1, 'confirmed')", [one.business]));
    expect(rows.map((r) => r.customer_name)).toEqual(["First", "Second"]);
  });

  test("income is what came in minus refunds, without deposits, by month in Manila", async () => {
    await change("usual_deposit = 3000");
    const { id } = await confirmed();
    await trip(id, "cash", "cash");
    const income = async () =>
      (await as(one.admin, () => db.query("select amount::float from monthly_income($1)", [one.business]))).rows.map((r) => r.amount);
    expect(await income()).toEqual([3000, 0]);
    const start = "date_trunc('month', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila'";
    await db.query(`update payments set created_at = ${start} - interval '1 second' where type = 'reservation_fee'`);
    expect(await income()).toEqual([2500, 500]);
    await db.query(`update payments set created_at = ${start} where type = 'reservation_fee'`);
    await db.query("insert into payments (booking_id, type, method, amount) values ($1, 'refund', 'cash', 400)", [id]);
    expect(await income()).toEqual([2600, 0]);
  });
});

test("two renters reserving the same car at the same moment: only one gets it", () =>
  withSavedShop(async (c, shop) => {
    const { rows } = await c.query("select slug from businesses where id = $1", [shop.business]);
    const sql = (mobile: string, car: string) =>
      `select reserve_car('${rows[0].slug}', '${car}', now() + interval '1 day', now() + interval '2 days', 'self_drive',
                          'in_town', 'Davao City', 'Renter', '${mobile}')`;
    for (let i = 0; i < 15; i++) {
      expect(reasons(await race(sql("09170000001", shop.car), sql("09170000002", shop.car)))).toEqual(["car_taken"]);
      await c.query("delete from bookings where business_id = $1", [shop.business]);
      // the same person tapping on two phones
      expect(reasons(await race(sql("09170000001", shop.car), sql("09170000001", shop.car2)))).toEqual(["phone_has_booking"]);
      // an old unpaid booking that both have to clear first
      await c.query("update bookings set hold_expires_at = now() - interval '1 minute' where business_id = $1", [shop.business]);
      await c.query("update bookings set vehicle_id = $2 where business_id = $1", [shop.business, shop.car]);
      expect(reasons(await race(sql("09170000003", shop.car), sql("09170000004", shop.car)))).toEqual(["car_taken"]);
      await c.query("delete from bookings where business_id = $1", [shop.business]);
    }
  }));

test("the renter cancels while the shop approves: both see the same end", () =>
  withSavedShop(async (c, shop) => {
    const claims = JSON.stringify({ sub: shop.owner, role: "authenticated" });
    for (let i = 0; i < 10; i++) {
      const id = await book(c, shop, "2027-01-10 08:00+08", "2027-01-12 08:00+08", {
        status: "payment_submitted", reservation_fee: 500, paid_with: "gcash", receipt_sent_at: "now()",
      });
      const { rows } = await c.query("select renter_key from bookings where id = $1", [id]);
      const results = await race(
        `select cancel_my_booking('${rows[0].renter_key}')`,
        `select set_config('request.jwt.claims', '${claims}', false); select check_fee('${id}', true)`,
      );
      expect(reasons(results)).toEqual([]);
      const end = await c.query(
        "select status, (select count(*)::int from payments where booking_id = b.id) as paid from bookings b where id = $1",
        [id],
      );
      expect(end.rows).toEqual([{ status: "cancelled", paid: 1 }]);
      await c.query("delete from bookings where business_id = $1", [shop.business]);
    }
  }));

test("two people record the same payment at the same moment: it counts once", () =>
  withSavedShop(async (c, shop) => {
    const as = (user: string, sql: string) =>
      `select set_config('request.jwt.claims', '${JSON.stringify({ sub: user, role: "authenticated" })}', false); select ${sql}`;
    for (let i = 0; i < 10; i++) {
      const id = await book(c, shop, "2027-01-10 08:00+08", "2027-01-12 08:00+08");
      const pay = `record_payment('${id}', 'balance', 'cash', 1500)`;
      expect(reasons(await race(as(shop.owner, pay), as(shop.admin, pay)))).toEqual(["already_done"]);
      await c.query("delete from bookings where business_id = $1", [shop.business]);
    }
  }));

test("two people tap pickup at the same moment: it happens once", () =>
  withSavedShop(async (c, shop) => {
    const as = (user: string, sql: string) =>
      `select set_config('request.jwt.claims', '${JSON.stringify({ sub: user, role: "authenticated" })}', false); select ${sql}`;
    for (let i = 0; i < 10; i++) {
      const id = await book(c, shop, "2027-01-10 08:00+08", "2027-01-12 08:00+08");
      const go = `start_trip('${id}', 'cash', 1500)`;
      expect(reasons(await race(as(shop.owner, go), as(shop.admin, go)))).toEqual(["already_done"]);
      const { rows } = await c.query("select count(*)::int as paid from payments where booking_id = $1", [id]);
      expect(rows).toEqual([{ paid: 1 }]);
      await c.query("delete from bookings where business_id = $1", [shop.business]);
    }
  }));

test("the shop blocks dates while a renter reserves them: only one gets the car", () =>
  withSavedShop(async (c, shop) => {
    const { rows } = await c.query("select slug from businesses where id = $1", [shop.business]);
    const claims = JSON.stringify({ sub: shop.owner, role: "authenticated" });
    for (let i = 0; i < 15; i++) {
      const results = await race(
        `select reserve_car('${rows[0].slug}', '${shop.car}', now() + interval '1 day', now() + interval '2 days', 'self_drive',
                            'in_town', 'Davao City', 'Renter', '09170000001')`,
        `select set_config('request.jwt.claims', '${claims}', false);
         select block_dates('${shop.car}', now() + interval '30 hours', now() + interval '3 days', 'maintenance')`,
      );
      expect(reasons(results)).toEqual(["car_taken"]);
      await c.query("delete from bookings where business_id = $1", [shop.business]);
      await c.query("delete from date_blocks where business_id = $1", [shop.business]);
    }
  }));
