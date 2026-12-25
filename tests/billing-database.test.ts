// What a shop pays for its plan. The database works out every amount and date.
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test } from "vitest";
import { as, book, db, makeShop, race, reasons, refused, withSavedShop, type Shop } from "./database-tools";

type Cycle = "monthly" | "annual";
let shop: Shop;

const one = async (sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0];
const set = (changes: string) => db.query(`update subscriptions set ${changes} where business_id = $1`, [shop.business]);
/** Dates as days from now, so they are easy to check. */
const state = () =>
  one(
    `select status, plan_id as plan, billing_cycle as cycle, extra_vehicles as extra, next_period_paid as paid_ahead,
            pending_plan_id as next_plan, pending_billing_cycle as next_cycle, pending_extra_vehicles as next_extra
     from subscriptions where business_id = $1`,
    [shop.business],
  );
const same = async (column: string, sql: string) =>
  (await one(`select ${column} is not distinct from (${sql}) as yes from subscriptions where business_id = $1`, [shop.business])).yes;
const later = (date: string, months: string) =>
  `((${date}) at time zone 'Asia/Manila' + interval '${months}') at time zone 'Asia/Manila'`;

const quoteAs = (user: string, plan: string, cycle: Cycle | null = "monthly", extra: number | null = 0) =>
  as(user, () =>
    one("select kind, pay_now::float, from_then::float, starts, until, problem from plan_quote($1, $2, $3)", [plan, cycle, extra]),
  );
const quote = (plan: string, cycle: Cycle = "monthly", extra = 0) => quoteAs(shop.owner, plan, cycle, extra);
const start = (plan: string, cycle: Cycle, extra: number, seen: number | null) =>
  as(shop.owner, () => one("select invoice, amount::float, description from start_payment($1, $2, $3, $4)", [plan, cycle, extra, seen]));
const settle = (checkout: string, amount: number) =>
  db.query("select settle_invoice($1, $2, 'gcash', $3)", [checkout, `pay_${checkout}`, amount]);
const change = (plan: string, cycle: Cycle = "monthly", extra = 0) =>
  as(shop.owner, () => db.query("select change_plan_later($1, $2, $3)", [plan, cycle, extra]));

/** Starts a payment and gives it a payment page, but doesn't pay. */
async function open(plan: string, cycle: Cycle = "monthly", extra = 0) {
  const { pay_now } = await quote(plan, cycle, extra);
  const { invoice, amount, description } = await start(plan, cycle, extra, pay_now);
  const checkout = `cs_${randomUUID()}`;
  await db.query("select attach_checkout($1, $2)", [invoice, checkout]);
  return { invoice, amount, description, checkout };
}
async function pay(plan: string, cycle: Cycle = "monthly", extra = 0) {
  const bill = await open(plan, cycle, extra);
  await settle(bill.checkout, bill.amount);
  return bill;
}
/** A shop halfway through a paid month of 30 days. */
const halfway = (plan = "starter", extra = 0) =>
  set(`status = 'active', plan_id = '${plan}', extra_vehicles = ${extra}, trial_ends_at = now() - interval '20 days',
       current_period_start = now() - interval '15 days', current_period_end = now() + interval '15 days'`);
const move = () => db.query("select private.move_subscriptions($1)", [shop.business]);
const cars = async (count: number) => {
  for (let i = 0; i < count; i++)
    await db.query(
      `insert into vehicles (business_id, name_model, category, transmission, seats, fuel_type, self_drive_rate)
       values ($1, 'Toyota Wigo', 'hatchback', 'manual', 5, 'gasoline', 1200)`,
      [shop.business],
    );
};

beforeEach(async () => {
  shop = await makeShop(db, "test-billing"); // 2 cars, 2 people
  await db.query("delete from memberships where user_id = $1", [shop.admin]); // Starter is for 1 person
  await set("trial_ends_at = now() + interval '5 days'");
});

describe("the free trial", () => {
  test("paying keeps the free days that are left", async () => {
    expect(await quote("starter")).toMatchObject({ kind: "period", pay_now: 499, from_then: 499, problem: null });
    expect(await pay("starter")).toMatchObject({ amount: 499, description: "Starter plan, 1 month" });
    expect(await state()).toMatchObject({ status: "active", plan: "starter", cycle: "monthly", extra: 0, paid_ahead: false });
    expect(await same("current_period_start", "now()")).toBe(true);
    expect(await same("current_period_end", later("now() + interval '5 days'", "1 month"))).toBe(true);
  });

  test("a year costs 10 months", async () => {
    expect(await pay("growth", "annual", 2)).toMatchObject({ amount: 9990 + 4000, description: "Growth plan with 2 extra cars, 1 year" });
    expect(await state()).toMatchObject({ plan: "growth", cycle: "annual", extra: 2 });
    expect(await same("current_period_end", later("now() + interval '5 days'", "1 year"))).toBe(true);
  });

  test("keeps working until it ends, then gives 7 days, then the shop is locked", async () => {
    await move();
    expect((await state()).status).toBe("trial");
    await set("trial_ends_at = now()");
    await move();
    expect((await state()).status).toBe("past_due");
    expect(await same("grace_ends_at", "now() + interval '7 days'")).toBe(true);
    await move();
    expect((await state()).status).toBe("past_due");
    await set("grace_ends_at = now()");
    await move();
    expect((await state()).status).toBe("locked");
    await move();
    expect((await state()).status).toBe("locked");
  });

  test.each(["past_due", "locked"])("the first payment when %s starts today", async (status) => {
    await set(`status = '${status}', trial_ends_at = now() - interval '9 days', grace_ends_at = now() + interval '1 day'`);
    await pay("starter");
    expect(await state()).toMatchObject({ status: "active", plan: "starter" });
    expect(await same("current_period_start", "now()")).toBe(true);
    expect(await same("current_period_end", later("now()", "1 month"))).toBe(true);
    expect(await same("grace_ends_at", "null::timestamptz")).toBe(true);
  });
});

describe("the next month", () => {
  test("can be paid from 7 days before the end, and starts at the end", async () => {
    await halfway();
    expect(await quote("starter")).toMatchObject({ kind: "later" });
    await set("current_period_end = now() + interval '7 days'");
    expect(await quote("starter")).toMatchObject({ kind: "period", pay_now: 499 });
    await pay("starter");
    expect(await state()).toMatchObject({ status: "active", paid_ahead: true });
    expect(await same("current_period_end", "now() + interval '7 days'")).toBe(true);
    // paying twice isn't possible
    expect(await refused(() => quote("starter"))).toBe("next_paid");

    await set("current_period_end = now() - interval '1 minute'");
    await move();
    expect(await state()).toMatchObject({ status: "active", paid_ahead: false });
    expect(await same("current_period_start", "now() - interval '1 minute'")).toBe(true);
    expect(await same("current_period_end", later("now() - interval '1 minute'", "1 month"))).toBe(true);
  });

  test("not paid: 7 more days, and those days count once it's paid", async () => {
    await halfway();
    await set("current_period_end = now() - interval '1 minute'");
    await move();
    expect((await state()).status).toBe("past_due");
    await set("current_period_end = now() - interval '3 days', grace_ends_at = now() + interval '4 days'");
    await pay("starter");
    expect(await state()).toMatchObject({ status: "active", paid_ahead: false });
    expect(await same("current_period_end", later("now() - interval '3 days'", "1 month"))).toBe(true);
  });

  test("a shop locked for months only pays for the 7 days it could still use", async () => {
    await halfway();
    await set(`status = 'locked', current_period_start = now() - interval '130 days', current_period_end = now() - interval '100 days',
               grace_ends_at = now() - interval '93 days'`);
    await pay("starter");
    expect((await state()).status).toBe("active");
    expect(await same("current_period_end", later("now() - interval '7 days'", "1 month"))).toBe(true);
  });

  test("a smaller plan paid ahead starts with the next month", async () => {
    await halfway("growth", 1);
    await change("starter", "annual");
    expect(await state()).toMatchObject({ plan: "growth", extra: 1, next_plan: "starter", next_cycle: "annual", next_extra: 0 });
    await set("current_period_end = now() + interval '2 days'");
    expect(await pay("starter", "annual")).toMatchObject({ amount: 4990 });
    expect(await state()).toMatchObject({ plan: "growth", extra: 1, paid_ahead: true, next_plan: "starter" });
    // it already has to fit
    expect(await one("select private.limits($1) as l", [shop.business])).toEqual({ l: "(3,1)" });
    await cars(1);
    expect(await refused(() => cars(1))).toBe("car_limit");

    await set("current_period_end = now()");
    await move();
    expect(await state()).toEqual({
      status: "active", plan: "starter", cycle: "annual", extra: 0, paid_ahead: false, next_plan: null, next_cycle: null, next_extra: null,
    });
    expect(await same("current_period_end", later("now()", "1 year"))).toBe(true);
  });
});

describe("more room now", () => {
  test("costs the difference for the days that are left", async () => {
    await halfway();
    expect(await quote("starter", "monthly", 2)).toMatchObject({ kind: "change", pay_now: 200, from_then: 899 });
    expect(await quote("growth")).toMatchObject({ kind: "change", pay_now: 250, from_then: 999 });
    expect(await pay("starter", "monthly", 2)).toMatchObject({ amount: 200, description: "2 more extra cars" });
    expect(await state()).toMatchObject({ plan: "starter", extra: 2 });
    // from 899 to 999. The extra cars aren't needed anymore
    expect(await pay("growth")).toMatchObject({ amount: 50, description: "Change to Growth plan" });
    expect(await state()).toMatchObject({ status: "active", plan: "growth", extra: 0, paid_ahead: false });
    expect(await same("current_period_end", "now() + interval '15 days'")).toBe(true);
  });

  test("at least 20 pesos, and nothing when there's no difference", async () => {
    await halfway();
    await set("current_period_end = now() + interval '1 day'");
    expect(await quote("starter", "monthly", 1)).toMatchObject({ kind: "change", pay_now: 20 });
    await set("extra_vehicles = 3, current_period_end = now() + interval '15 days'"); // 1,099, more than Growth
    expect(await quote("growth")).toMatchObject({ kind: "change", pay_now: 0 });
    const { invoice } = await start("growth", "monthly", 0, 0);
    expect(await state()).toMatchObject({ plan: "growth", extra: 0 });
    expect((await one("select status from invoices where id = $1", [invoice])).status).toBe("paid");
  });

  test("a new cycle waits for the next payment", async () => {
    await halfway();
    expect(await quote("growth", "annual")).toMatchObject({ kind: "change", pay_now: 250, from_then: 9990 });
    await pay("growth", "annual");
    expect(await state()).toMatchObject({ plan: "growth", cycle: "monthly", next_cycle: "annual" });
  });

  test("the next month is already paid: its difference is paid too", async () => {
    await halfway();
    await set("next_period_paid = true");
    expect(await quote("growth")).toMatchObject({ kind: "change", pay_now: 750 });
    expect(await refused(() => quote("growth", "annual"))).toBe("next_paid");
    await pay("growth");
    expect(await state()).toMatchObject({ plan: "growth", paid_ahead: true, next_plan: null });
  });

  test("a smaller plan is already paid, but the shop keeps this one", async () => {
    await halfway("growth");
    await set("next_period_paid = true, pending_plan_id = 'starter'");
    expect(await quote("growth")).toMatchObject({ kind: "change", pay_now: 500 });
    expect(await pay("growth")).toMatchObject({ description: "Keep Growth plan" });
    expect(await state()).toMatchObject({ plan: "growth", paid_ahead: true, next_plan: null });
    expect(await refused(() => quote("starter"))).toBe("next_paid");
  });
});

describe("less from the next payment", () => {
  test("costs nothing now and can be taken back", async () => {
    await halfway("growth", 2);
    expect(await quote("starter")).toMatchObject({ kind: "later", pay_now: 0, from_then: 499 });
    await change("starter");
    expect(await state()).toMatchObject({ plan: "growth", extra: 2, next_plan: "starter", next_extra: 0 });
    await change("growth", "monthly", 2);
    expect(await state()).toMatchObject({ plan: "growth", extra: 2, next_plan: null, next_extra: null });
    await change("growth", "monthly", 1);
    expect(await state()).toMatchObject({ next_plan: null, next_extra: 1 });
  });

  test("more room can't be planned without paying", async () => {
    await halfway();
    expect(await refused(() => change("growth"))).toBe("pay_first");
    expect(await refused(() => start("starter", "annual", 0, 9999))).toBe("nothing_to_pay");
    await set("status = 'past_due', grace_ends_at = now() + interval '1 day'");
    expect(await refused(() => change("starter"))).toBe("pay_first");
  });

  test("the cars and people have to fit", async () => {
    await halfway("growth");
    await cars(2); // 4
    expect((await quote("starter")).problem).toBe("too_many_cars");
    expect(await refused(() => change("starter"))).toBe("too_many_cars");
    expect((await quote("starter", "monthly", 1)).problem).toBeNull();
    await db.query("insert into memberships values ($1, $2, 'admin')", [shop.admin, shop.business]);
    expect((await quote("starter", "monthly", 1)).problem).toBe("too_many_people");
    await set("status = 'locked'");
    expect(await refused(() => start("starter", "monthly", 1, 9999))).toBe("too_many_people");
  });
});

describe("a founding shop", () => {
  beforeEach(() => halfway().then(() => set("is_founding = true, locked_plan_id = 'starter', locked_price_monthly = 399")));

  test("keeps its own price for its own plan", async () => {
    expect(await quote("starter", "monthly", 1)).toMatchObject({ pay_now: 100, from_then: 599 });
    expect(await quote("starter", "annual")).toMatchObject({ from_then: 3990 });
    expect(await quote("growth")).toMatchObject({ pay_now: 300, from_then: 999 });
    await pay("starter", "monthly", 1);
    expect(await one("select locked_price_monthly::float as p from subscriptions where business_id = $1", [shop.business])).toEqual({ p: 399 });
  });

  test("pays the normal price for another plan, and its own again when it comes back", async () => {
    await pay("growth");
    expect(await quote("growth", "monthly", 1)).toMatchObject({ from_then: 1199 });
    expect(await quote("starter")).toMatchObject({ kind: "later", from_then: 399 });
  });

  test("can have its price before it chose a plan", async () => {
    await set("status = 'trial', plan_id = 'business', trial_ends_at = now() + interval '5 days', current_period_start = null, current_period_end = null");
    expect(await quote("starter")).toMatchObject({ kind: "period", pay_now: 399 });
    expect(await quote("business")).toMatchObject({ pay_now: 1799 });
  });
});

describe("paying", () => {
  test("the same payment counts once", async () => {
    const { checkout, amount } = await pay("starter");
    const before = await one("select * from subscriptions where business_id = $1", [shop.business]);
    await settle(checkout, amount);
    expect(await one("select * from subscriptions where business_id = $1", [shop.business])).toEqual(before);
  });

  test("a wrong amount, an unknown or a cancelled payment changes nothing", async () => {
    const { invoice, checkout } = await open("starter");
    expect(await refused(() => settle(checkout, 20))).toBe("wrong_amount");
    expect(await refused(() => settle("cs_other", 499))).toBe("not_found");
    await db.query("select void_invoice($1, 'cs_other')", [invoice]);
    expect((await one("select status from invoices where id = $1", [invoice])).status).toBe("unpaid");
    await db.query("select void_invoice($1, $2)", [invoice, checkout]);
    expect(await refused(() => settle(checkout, 499))).toBe("invoice_void");
    expect((await state()).status).toBe("trial");
  });

  test("one payment at a time", async () => {
    const first = await start("starter", "monthly", 0, 499);
    await start("growth", "monthly", 0, 999); // the first one never got a payment page
    expect(await refused(() => db.query("select attach_checkout($1, 'cs_late')", [first.invoice]))).toBe("invoice_gone");
    await db.query("update invoices set checkout_id = 'cs_open' where status = 'unpaid' and business_id = $1", [shop.business]);
    expect(await refused(() => start("starter", "monthly", 0, 499))).toBe("payment_open");
  });

  test("never more than the amount on the screen", async () => {
    expect(await refused(() => start("starter", "monthly", 0, 498))).toBe("amount_changed");
    expect(await refused(() => start("starter", "monthly", 0, null))).toBe("amount_changed");
  });

  test("the shop can't grow out of a plan while paying for it", async () => {
    const { invoice, checkout } = await open("starter");
    await cars(1);
    expect(await refused(() => cars(1))).toBe("car_limit");
    expect(await as(shop.owner, () => one("select * from my_limits()"))).toEqual({ cars: 3, people: 1 });
    await db.query("select void_invoice($1, $2)", [invoice, checkout]);
    await cars(1);
    expect(await as(shop.owner, () => one("select * from my_limits()"))).toEqual({ cars: 15, people: 5 });
  });

  test("Premium has no limits", async () => {
    await pay("premium");
    expect(await as(shop.owner, () => one("select * from my_limits()"))).toEqual({ cars: null, people: null });
    await cars(20);
  });

  test("a payment that arrives after the trial ended still counts", async () => {
    const { checkout, amount } = await open("starter");
    await set("status = 'locked', trial_ends_at = now() - interval '10 days', grace_ends_at = now() - interval '3 days'");
    await settle(checkout, amount);
    expect(await state()).toMatchObject({ status: "active", plan: "starter" });
    expect(await same("current_period_end", later("now()", "1 month"))).toBe(true);
  });

  test.each([
    ["nothing", "monthly", 0],
    ["starter", null, 0],
    ["starter", "monthly", null],
    ["starter", "monthly", -1],
    ["starter", "monthly", 201],
    ["premium", "monthly", 1],
  ] as const)("refuses %s %s with %s extra", async (plan, cycle, extra) => {
    expect(await refused(() => quoteAs(shop.owner, plan, cycle, extra))).toBe("bad_plan");
  });
});

describe("who may do it", () => {
  test("only the owner", async () => {
    await db.query("insert into memberships values ($1, $2, 'admin')", [shop.admin, shop.business]);
    for (const user of [shop.admin, randomUUID()]) {
      expect(await refused(() => quoteAs(user, "growth"))).toBe("not_allowed");
      expect(await refused(() => as(user, () => db.query("select start_payment('growth', 'monthly', 0, 999)")))).toBe("not_allowed");
      expect(await refused(() => as(user, () => db.query("select change_plan_later('growth', 'monthly', 0)")))).toBe("not_allowed");
    }
  });

  test("nobody can say that something was paid", async () => {
    const { invoice, checkout } = await open("starter");
    for (const user of [shop.owner, null])
      for (const sql of [
        `select settle_invoice('${checkout}', 'pay_1', 'gcash', 499)`,
        `select attach_checkout('${invoice}', 'cs_1')`,
        `select void_invoice('${invoice}', '${checkout}')`,
        `update invoices set status = 'paid'`,
        `update subscriptions set status = 'active', next_period_paid = true`,
        `select private.move_subscriptions(null)`,
        `select private.limits('${shop.business}')`,
      ])
        expect(await refused(() => as(user, () => db.query(sql)))).toContain("permission denied");
  });

  test("a locked shop can pay and get smaller, and nothing else", async () => {
    await db.query("insert into memberships values ($1, $2, 'admin')", [shop.admin, shop.business]);
    await db.query("update vehicles set archived_at = now() where id = $1", [shop.car2]);
    await set("status = 'locked'");
    const archive = (user: string, car: string) => refused(() => as(user, () => db.query("select archive_car($1)", [car])));
    expect(await archive(shop.admin, shop.car)).toBe("not_allowed");
    expect(await archive(randomUUID(), shop.car)).toBe("not_allowed");
    await as(shop.owner, async () => {
      for (const sql of [
        `update vehicles set archived_at = null where id = '${shop.car2}'`,
        `update vehicles set self_drive_rate = 1 where id = '${shop.car}'`,
      ])
        expect(await db.query(sql)).toHaveProperty("rowCount", 0);
      await db.query("select archive_car($1)", [shop.car]);
      expect(await db.query("delete from memberships where role = 'admin'")).toHaveProperty("rowCount", 1);
    });
    expect(await one("select count(*)::int as left from vehicles where business_id = $1 and archived_at is null", [shop.business])).toEqual({ left: 0 });
    await pay("starter");
    expect((await state()).status).toBe("active");
  });

  test("a car with a booking stays", async () => {
    await book(db, shop, "2027-01-10 08:00+08", "2027-01-12 08:00+08");
    expect(await refused(() => as(shop.owner, () => db.query("select archive_car($1)", [shop.car])))).toBe("car_has_bookings");
  });
});

describe("at the same moment", () => {
  const saved = (run: (sql: (user: string, what: string) => string, owner: string, business: string, c: Parameters<Parameters<typeof withSavedShop>[0]>[0]) => Promise<void>) =>
    withSavedShop(async (c, made) => {
      await c.query("delete from memberships where user_id = $1", [made.admin]);
      await c.query("update subscriptions set trial_ends_at = now() + interval '5 days' where business_id = $1", [made.business]);
      await run(
        (user, what) => `select set_config('request.jwt.claims', '${JSON.stringify({ sub: user, role: "authenticated" })}', false); select ${what}`,
        made.owner,
        made.business,
        c,
      );
    });

  test("PayMongo reports a payment twice: one month, not two", () =>
    saved(async (sql, owner, business, c) => {
      await c.query(sql(owner, "start_payment('starter', 'monthly', 0, 499)"));
      await c.query("select attach_checkout(id, $2) from invoices where business_id = $1", [business, `cs_${business}`]);
      const paid = `select settle_invoice('cs_${business}', 'pay_${business}', 'gcash', 499)`;
      expect(reasons(await race(paid, paid))).toEqual([]);
      const { rows } = await c.query("select status, current_period_end < now() + interval '40 days' as once from subscriptions where business_id = $1", [business]);
      expect(rows).toEqual([{ status: "active", once: true }]);
    }));

  test("two taps on Pay make one bill", () =>
    saved(async (sql, owner, business, c) => {
      for (let i = 0; i < 10; i++) {
        const go = sql(owner, "start_payment('starter', 'monthly', 0, 499)");
        expect(reasons(await race(go, go))).toEqual([]);
        const { rows } = await c.query("select count(*)::int as open from invoices where business_id = $1 and status = 'unpaid'", [business]);
        expect(rows).toEqual([{ open: 1 }]);
      }
    }));

  test("a car is added while a small plan is chosen: they never both work", () =>
    saved(async (sql, owner, business, c) => {
      const add = `insert into vehicles (business_id, name_model, category, transmission, seats, fuel_type, self_drive_rate)
                   values ('${business}', 'Toyota Wigo', 'hatchback', 'manual', 5, 'gasoline', 1200)`;
      await c.query(add); // 3 cars
      for (let i = 0; i < 10; i++) {
        const [reason, ...more] = reasons(await race(add, sql(owner, "start_payment('starter', 'monthly', 0, 499)")));
        expect(["car_limit", "too_many_cars"]).toContain(reason);
        expect(more).toEqual([]);
        await c.query("delete from invoices where business_id = $1", [business]);
        await c.query("delete from vehicles where id in (select id from vehicles where business_id = $1 order by created_at desc offset 3)", [business]);
        const { rows } = await c.query("select count(*)::int as cars from vehicles where business_id = $1", [business]);
        expect(rows).toEqual([{ cars: 3 }]);
      }
    }));
});
