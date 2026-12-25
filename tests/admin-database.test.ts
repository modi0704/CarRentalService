// What the RentaKo owner can see and do, and that nobody else can.
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test } from "vitest";
import { as, book, db, makeShop, refused, type Shop } from "./database-tools";

let shop: Shop;
let other: Shop;
let boss: string;

const one = async (sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0];
const set = (changes: string, of = shop) =>
  db.query(`update subscriptions set ${changes} where business_id = $1`, [of.business]);
const now = () => one("select *, trial_ends_at::text, current_period_end::text from subscriptions where business_id = $1", [shop.business]);
/** Rounded days from now. */
const daysTo = async (column: string) =>
  (await one(`select round(extract(epoch from ${column} - now()) / 86400)::int as days from subscriptions where business_id = $1`, [shop.business])).days;
const history = async () => (await db.query("select what from admin_log where business_id = $1 order by id", [shop.business])).rows.map((row) => row.what);

/** As the RentaKo owner. */
const call = (name: string, ...values: unknown[]) =>
  as(boss, async () => (await db.query(`select * from ${name}(${values.map((_, i) => `$${i + 1}`)})`, values)).rows);
const why = (name: string, ...values: unknown[]) => refused(() => call(name, ...values));

const paidMonth = (changes = "") =>
  set(`status = 'active', plan_id = 'starter', trial_ends_at = now() - interval '20 days',
       current_period_start = now() - interval '15 days', current_period_end = now() + interval '15 days' ${changes}`);

/** The shop starts a payment and gets to PayMongo's page. */
async function open(plan = "starter") {
  const { invoice } = await as(shop.owner, () => one("select invoice from start_payment($1, 'monthly', 0, 99999)", [plan]));
  const checkout = `cs_${randomUUID()}`;
  await db.query("select attach_checkout($1, $2)", [invoice, checkout]);
  return { invoice, checkout };
}

beforeEach(async () => {
  [shop, other] = [await makeShop(db, "test-admin"), await makeShop(db, "test-admin-two")];
  await db.query("delete from memberships where user_id = $1", [shop.admin]); // Starter is for 1 person
  for (const one of [shop, other]) await set("trial_ends_at = now() + interval '5 days'", one);
  boss = randomUUID();
  await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, 'boss@test.local', '{}')", [boss]);
  await db.query("insert into super_admins (user_id) values ($1)", [boss]);
});

describe("who is a super-admin", () => {
  const all: [string, unknown[]][] = [
    ["admin_totals", []],
    ["admin_shops", []],
    ["admin_invoices", ["shop"]],
    ["admin_history", ["shop"]],
    ["admin_extend_trial", ["shop", 7]],
    ["admin_founding_price", ["shop", "starter", 399]],
    ["admin_lock", ["shop", "No reason"]],
    ["admin_unlock", ["shop"]],
    ["admin_mark_paid", ["bill", "cash"]],
    ["admin_quote", ["shop", "starter", "monthly", 0]],
    ["admin_record_payment", ["shop", "starter", "monthly", 0, 499, "cash"]],
    ["admin_save_contact", [null, null, "RentaKo", null]],
  ];

  test("these are all of its functions", async () => {
    const { rows } = await db.query("select proname as name from pg_proc where pronamespace = 'public'::regnamespace and proname like 'admin\\_%'");
    expect(rows.map((row) => row.name).sort()).toEqual(all.map(([name]) => name).sort());
  });

  test.each(all)("%s is refused for shops and visitors", async (name, values) => {
    const { invoice } = await open();
    const real = values.map((value) => (value === "shop" ? shop.business : value === "bill" ? invoice : value));
    const before = await now();
    const run = () => db.query(`select * from ${name}(${real.map((_, i) => `$${i + 1}`)})`, real);
    for (const user of [shop.owner, other.owner]) expect(await refused(() => as(user, run))).toBe("not_allowed");
    expect(await refused(() => as(null, run))).toBe(`permission denied for function ${name}`);
    expect(await now()).toEqual(before);
  });

  test.each(all)("%s needs the code from the phone too", async (name, values) => {
    const real = values.map((value) => (value === "shop" ? shop.business : value === "bill" ? randomUUID() : value));
    const run = () => db.query(`select * from ${name}(${real.map((_, i) => `$${i + 1}`)})`, real);
    for (const aal of ["aal1", ""]) expect(await refused(() => as(boss, run, aal))).toBe("needs_code");
  });

  test("nobody can make themselves one", async () => {
    for (const user of [shop.owner, boss]) {
      for (const sql of [
        `insert into super_admins (user_id) values ('${shop.owner}')`,
        "select * from super_admins",
        "delete from super_admins",
        "select * from admin_log",
        "delete from admin_log",
      ])
        expect(await refused(() => as(user, () => db.query(sql)))).toMatch(/^permission denied/);
    }
  });

  test("the right ends at once", async () => {
    expect(await as(boss, () => one("select is_super_admin() as yes"))).toEqual({ yes: true });
    await db.query("delete from super_admins where user_id = $1", [boss]);
    expect(await as(boss, () => one("select is_super_admin() as yes"))).toEqual({ yes: false });
    expect(await why("admin_shops")).toBe("not_allowed");
  });

  test("it sees no renters, cars or settings of a shop", async () => {
    await book(db, shop, "2027-03-01T08:00+08", "2027-03-02T08:00+08");
    for (const table of ["bookings", "payments", "vehicles", "businesses", "memberships", "subscriptions", "invoices"])
      expect(await as(boss, () => one(`select count(*)::int as n from ${table}`))).toEqual({ n: 0 });
  });
});

describe("the list", () => {
  const mine = async (...values: unknown[]) => (await call("admin_shops", ...values)).filter((row) => [shop.business, other.business].includes(row.id));

  test("shows each shop with its cars, team and new bookings", async () => {
    await book(db, shop, "2027-03-01T08:00+08", "2027-03-02T08:00+08");
    await db.query("update vehicles set archived_at = now() where id = $1", [shop.car2]);
    await db.query("update auth.users set last_sign_in_at = '2026-12-01T00:00Z' where id = $1", [shop.owner]);
    const [row] = await call("admin_shops", shop.business);
    expect(row).toMatchObject({ slug: "test-admin", cars: 1, car_limit: 15, people: 1, new_bookings: 1, status: "trial" });
    expect(row.owner_email).toBe(`${shop.owner}@test.local`);
    expect(row.last_used.toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });

  test("search and status", async () => {
    await db.query("update businesses set name = 'Peña Rentals', base_city = 'Cotabato City' where id = $1", [shop.business]);
    await set("status = 'locked'", other);
    const slugs = async (show: string | null, typed: string) => (await mine(null, show, typed)).map((row) => row.slug);
    expect((await slugs(null, "")).sort()).toEqual(["test-admin", "test-admin-two"]);
    expect(await slugs(null, "pena cotabato")).toEqual(["test-admin"]);
    expect(await slugs(null, `${shop.owner}@test.local`)).toEqual(["test-admin"]);
    expect(await slugs("locked", "")).toEqual(["test-admin-two"]);
    expect(await slugs("locked", "pena")).toEqual([]);
  });

  test("money each month: only paid shops, a year counts as 12 months", async () => {
    const paid = async () => (await call("admin_totals")).find((row) => row.status === "active")?.monthly ?? 0;
    const before = Number(await paid());
    await paidMonth(", extra_vehicles = 2");
    expect(Number(await paid()) - before).toBeCloseTo(899);
    await set("billing_cycle = 'annual', extra_vehicles = 0, locked_plan_id = 'starter', locked_price_monthly = 300");
    expect(Number(await paid()) - before).toBeCloseTo(250);
    await set("status = 'past_due', grace_ends_at = now() + interval '7 days'");
    expect(Number(await paid()) - before).toBeCloseTo(0);
  });
});

describe("a longer trial", () => {
  test("adds to the days that are left", async () => {
    await call("admin_extend_trial", shop.business, 7);
    expect(await daysTo("trial_ends_at")).toBe(12);
    expect((await history())[0]).toMatch(/^Free trial: 7 more days, until [A-Z][a-z]{2} \d{1,2}, \d{4}$/);
  });

  test("starts from today when it was over, also for a locked shop", async () => {
    await set("status = 'locked', trial_ends_at = now() - interval '30 days'");
    await call("admin_extend_trial", shop.business, 14);
    expect(await daysTo("trial_ends_at")).toBe(14);
    expect(await now()).toMatchObject({ status: "trial", grace_ends_at: null });
  });

  test("not for a shop that paid, one that RentaKo locked, or a strange number", async () => {
    for (const days of [0, -5, 61, null]) expect(await why("admin_extend_trial", shop.business, days)).toBe("bad_days");
    expect(await why("admin_extend_trial", randomUUID(), 7)).toBe("not_found");
    await call("admin_lock", shop.business, "Fake shop");
    expect(await why("admin_extend_trial", shop.business, 7)).toBe("locked_by_rentako");
    await call("admin_unlock", shop.business);
    await paidMonth();
    expect(await why("admin_extend_trial", shop.business, 7)).toBe("no_trial");
  });
});

describe("a founding price", () => {
  test("is what the shop pays from then on", async () => {
    await call("admin_founding_price", shop.business, "starter", 399);
    expect(await now()).toMatchObject({ is_founding: true, locked_plan_id: "starter", locked_price_monthly: "399.00" });
    expect(await as(shop.owner, () => one("select pay_now::float from plan_quote('starter', 'annual', 0)"))).toEqual({ pay_now: 3990 });
    await call("admin_founding_price", shop.business);
    expect(await now()).toMatchObject({ is_founding: false, locked_plan_id: null, locked_price_monthly: null });
    expect(await history()).toEqual(["Founding price: ₱399 a month for Starter", "Founding price of ₱399 a month for Starter ended"]);
  });

  test("must be lower than normal, in whole pesos and at least ₱20", async () => {
    for (const price of [499, 600, 19, 0, -1, 399.5, null]) expect(await why("admin_founding_price", shop.business, "starter", price)).toBe("bad_price");
    expect(await why("admin_founding_price", shop.business, "gold", 100)).toBe("bad_plan");
  });

  test("waits while a payment with the old price is open", async () => {
    await open();
    expect(await why("admin_founding_price", shop.business, "starter", 399)).toBe("payment_open");
  });
});

describe("locking", () => {
  const view = () => as(shop.owner, () => one("select pay_now::float from plan_quote('starter', 'monthly', 0)"));

  test("paying doesn't open it, only RentaKo does", async () => {
    await paidMonth();
    await call("admin_lock", shop.business, "  Fake shop ");
    expect(await now()).toMatchObject({ status: "locked", lock_reason: "Fake shop" });
    expect(await refused(view)).toBe("locked_by_rentako");
    expect(await why("admin_quote", shop.business, "starter", "monthly", 0)).toBe("locked_by_rentako");
    expect(await why("admin_record_payment", shop.business, "starter", "monthly", 0, 499, "cash")).toBe("locked_by_rentako");
    await db.query("select private.move_subscriptions($1)", [shop.business]);
    expect(await now()).toMatchObject({ status: "locked" });
    await call("admin_unlock", shop.business);
    expect(await now()).toMatchObject({ status: "active", lock_reason: null });
    expect(await daysTo("current_period_end")).toBe(15);
    expect(await history()).toEqual(["Locked: Fake shop", "Unlocked"]);
  });

  test("a payment that was already on its way counts, but the shop stays locked", async () => {
    const { checkout } = await open();
    expect(await why("admin_lock", shop.business, "Fake shop")).toBe("payment_open");
    await set("status = 'locked', lock_reason = 'Fake shop'");
    await db.query("select settle_invoice($1, 'pay_1', 'gcash', 499)", [checkout]);
    expect(await now()).toMatchObject({ status: "locked", plan_id: "starter" });
    await call("admin_unlock", shop.business);
    expect(await now()).toMatchObject({ status: "active" });
  });

  test("needs a reason", async () => {
    for (const reason of [null, "", "  a ", "x".repeat(201)]) expect(await why("admin_lock", shop.business, reason)).toBe("bad_reason");
  });

  test("a trial goes on after it", async () => {
    await call("admin_lock", shop.business, "Fake shop");
    await call("admin_unlock", shop.business);
    expect(await now()).toMatchObject({ status: "trial" });
    expect(await daysTo("trial_ends_at")).toBe(5);
  });

  test("a shop that didn't pay gets 7 more days", async () => {
    await set("status = 'locked', trial_ends_at = now() - interval '30 days'");
    await call("admin_unlock", shop.business);
    expect(await now()).toMatchObject({ status: "past_due" });
    expect(await daysTo("grace_ends_at")).toBe(7);
    expect((await history())[0]).toMatch(/^Unlocked, with time to pay until /);
    await set("status = 'locked', current_period_start = now() - interval '60 days', current_period_end = now() - interval '30 days'");
    await call("admin_unlock", shop.business);
    expect(await now()).toMatchObject({ status: "past_due" });
  });

  test("a month that was paid ahead isn't lost", async () => {
    await paidMonth(", next_period_paid = true");
    await call("admin_lock", shop.business, "Fake shop");
    await set("current_period_start = now() - interval '35 days', current_period_end = now() - interval '5 days'");
    await call("admin_unlock", shop.business);
    expect(await now()).toMatchObject({ status: "active", next_period_paid: false });
  });
});

describe("money that came in another way", () => {
  test("marks the shop's own bill as paid and carries it out", async () => {
    const { invoice, checkout } = await open();
    await call("admin_mark_paid", invoice, "gcash", " 1234 567 890 ");
    expect(await now()).toMatchObject({ status: "active", plan_id: "starter" });
    expect(await one("select status, payment_method, external_ref from invoices where id = $1", [invoice])).toEqual({
      status: "paid",
      payment_method: "gcash",
      external_ref: "gcash:1234567890",
    });
    expect(await history()).toEqual(["Payment recorded: Starter plan, 1 month, ₱499"]);
    expect(await why("admin_mark_paid", invoice, "gcash")).toBe("invoice_gone");
    // PayMongo says it was paid there as well: a person has to look at it
    expect(await refused(() => db.query("select settle_invoice($1, 'pay_2', 'gcash', 499)", [checkout]))).toBe("paid_twice");
  });

  test("a payment without a bill", async () => {
    const [quote] = await call("admin_quote", shop.business, "growth", "annual", 0);
    expect(quote).toMatchObject({ kind: "period", pay_now: "9990.00" });
    expect(await why("admin_record_payment", shop.business, "growth", "annual", 0, 9000, "bank")).toBe("amount_changed");
    expect(await why("admin_record_payment", shop.business, "growth", "annual", 0, 20000, "bank")).toBe("amount_changed");
    await call("admin_record_payment", shop.business, "growth", "annual", 0, 9990, "bank");
    expect(await now()).toMatchObject({ status: "active", plan_id: "growth", billing_cycle: "annual" });
    const [bill] = await call("admin_invoices", shop.business);
    expect(bill).toMatchObject({ status: "paid", payment_method: "bank", external_ref: null, amount: "9990.00" });
  });

  test("the same reference number can't be used twice", async () => {
    await call("admin_record_payment", shop.business, "starter", "monthly", 0, 499, "gcash", "ab12");
    expect(await why("admin_record_payment", other.business, "business", "monthly", 0, 1799, "gcash", "AB 12")).toBe("reference_used");
    await call("admin_record_payment", other.business, "business", "monthly", 0, 1799, "maya", "AB12");
  });

  test("not while the shop is paying, not for nothing, and only in known ways", async () => {
    expect(await why("admin_record_payment", shop.business, "starter", "monthly", 0, 499, "crypto")).toBe("bad_way");
    await open();
    expect(await why("admin_record_payment", shop.business, "starter", "monthly", 0, 499, "cash")).toBe("payment_open");
    await db.query("update invoices set status = 'void' where business_id = $1", [shop.business]);
    await paidMonth();
    expect(await why("admin_record_payment", shop.business, "starter", "monthly", 0, 499, "cash")).toBe("nothing_to_pay");
    expect(await why("admin_mark_paid", randomUUID(), "cash")).toBe("not_found");
  });
});
