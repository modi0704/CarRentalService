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
