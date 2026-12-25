// Limits on reservations, how long things are kept, closing a shop, and how to reach RentaKo.
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, test } from "vitest";
import { as, asServer, block, book, db, makeShop, race, reasons, refused, withSavedShop, type Shop } from "./database-tools";

let shop: Shop;
let other: Shop;
const one = async (sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0];
const set = (changes: string, of = shop) => db.query(`update subscriptions set ${changes} where business_id = $1`, [of.business]);
const status = async () => (await one("select status from subscriptions where business_id = $1", [shop.business])).status;

beforeEach(async () => {
  [shop, other] = [await makeShop(db, "test-launch"), await makeShop(db, "test-launch-two")];
  for (const one of [shop, other]) await set("trial_ends_at = now() + interval '10 days'", one);
});

describe("how many reservations", () => {
  const ours = () => [shop.business, other.business];
  let day = 0;
  let phone = 9180000000;
  beforeEach(() => {
    day = 0;
  });
  /** Each time other dates, and another phone unless one is given. */
  const reserve = ({ from = "home", mobile = `0${phone++}`, at = "test-launch", car = shop.car } = {}) => {
    const start = `now() + interval '${++day * 2} days'`;
    return asServer(() =>
      one(
        `select * from reserve_car($1, $2, ${start}, ${start} + interval '1 day', 'self_drive', 'in_town', 'Davao', 'Renter', $3, null, $4)`,
        [at, car, mobile, from],
      ),
    );
  };
  const tries = async () => Number((await one("select count(*) from private.reservation_tries where business_id = any($1)", [ours()])).count);

  test("only our own server may reserve, so the connection can't be made up", async () => {
    const sql = "select * from reserve_car('test-launch', $1, now() + interval '1 day', now() + interval '2 days', 'self_drive', 'in_town', 'Davao', 'Renter', '09180000000')";
    for (const user of [null, shop.owner, other.owner])
      expect(await refused(() => as(user, () => db.query(sql, [shop.car])))).toBe("permission denied for function reserve_car");
  });

  test("3 unpaid ones from one connection, for each shop", async () => {
    for (let i = 0; i < 3; i++) await reserve();
    expect(await refused(() => reserve())).toBe("too_many_unpaid");
    await reserve({ from: "somewhere else" });
    await reserve({ at: "test-launch-two", car: other.car }); // another shop
  });

  test("a paid, cancelled or old one makes room", async () => {
    for (const change of ["status = 'payment_submitted'", "status = 'cancelled'", "hold_expires_at = now() - interval '1 minute'"]) {
      while (!(await refused(() => reserve()))) await reserve();
      expect(await refused(() => reserve())).toBe("too_many_unpaid");
      await db.query(`update bookings set ${change} where id = (select id from bookings where status = 'held' and hold_expires_at > now() and business_id = $1 limit 1)`, [shop.business]);
      await reserve();
    }
  });

  test("8 a day from one connection, also when they are cancelled each time", async () => {
    for (let i = 0; i < 8; i++) {
      await reserve();
      await db.query("update bookings set status = 'cancelled' where status = 'held' and business_id = any($1)", [ours()]);
    }
    expect(await refused(() => reserve())).toBe("too_many_today");
    await reserve({ from: "somewhere else" });
    await db.query("update private.reservation_tries set at = at - interval '25 hours'");
    await reserve();
  });

  test("5 a day with one phone number, in all shops together", async () => {
    const mobile = "09181111111";
    for (let i = 0; i < 5; i++) {
      await reserve(i % 2 ? { mobile, from: `place ${i}` } : { mobile, from: `place ${i}`, at: "test-launch-two", car: other.car });
      await db.query("update bookings set status = 'cancelled' where status = 'held' and business_id = any($1)", [ours()]);
    }
    expect(await refused(() => reserve({ mobile, from: "a new place" }))).toBe("too_many_today");
    await reserve({ from: "a new place" });
  });

  test("works without a connection too, and a refused one isn't counted", async () => {
    const start = "now() + interval '9 days'";
    const sql = `select * from reserve_car('test-launch', $1, ${start}, ${start} + interval '1 day', 'self_drive', 'in_town', 'Davao', 'Renter', '09182222222')`;
    await asServer(() => db.query(sql, [shop.car]));
    expect(await tries()).toBe(1);
    expect(await refused(() => asServer(() => db.query(sql.replace("09182222222", "09183333333"), [shop.car])))).toBe("car_taken");
    expect(await tries()).toBe(1);
  });

  test("an ID that didn't upload gives the try back, and old tries are deleted", async () => {
    const made = await reserve();
    await as(null, () => db.query("select undo_reservation($1)", [made.id_photo]));
    expect(await tries()).toBe(0);
    await reserve();
    await db.query("update private.reservation_tries set at = now() - interval '9 days'");
    await db.query("select private.expire_holds()");
    expect(await tries()).toBe(0);
  });

  test("nobody can read where a renter booked from", async () => {
    await reserve();
    for (const user of [null, shop.owner])
      expect(await refused(() => as(user, () => db.query("select * from private.reservation_tries")))).toMatch(/^permission denied/);
  });
});

test("many reservations at the same moment from one connection: never more than 3 unpaid", () =>
  withSavedShop(async (c, saved) => {
    const { rows } = await c.query("select slug from businesses where id = $1", [saved.business]);
    await c.query("update subscriptions set trial_ends_at = now() + interval '9 days' where business_id = $1", [saved.business]);
    const sql = (n: number) =>
      `select reserve_car('${rows[0].slug}', '${n % 2 ? saved.car : saved.car2}', now() + interval '${n + 1} days', now() + interval '${n + 2} days',
                          'self_drive', 'in_town', 'Davao', 'Renter', '0919000000${n}', null, 'one place')`;
    const results = (await Promise.all([0, 2, 4, 6].map((n) => race(sql(n), sql(n + 1))))).flat();
    expect(results.filter((one) => one.status === "fulfilled")).toHaveLength(3);
    expect(new Set(reasons(results))).toEqual(new Set(["too_many_unpaid"]));
    await c.query("delete from bookings where business_id = $1", [saved.business]);
  }));

describe("old ID photos", () => {
  const photo = () => `${shop.business}/${randomUUID()}.jpg`;
  const old = () => asServer(async () => (await db.query("select * from old_id_photos(100)")).rows.map((row) => row.booking));

  test.each([
    ["completed", "returned_at = now() - interval '91 days'", true],
    ["completed", "returned_at = now() - interval '89 days'", false],
    ["cancelled", "cancelled_at = now() - interval '8 days'", true],
    ["cancelled", "cancelled_at = now() - interval '6 days'", false],
    ["expired", "hold_expires_at = now() - interval '8 days'", true],
    ["expired", "hold_expires_at = now() - interval '6 days'", false],
    ["active", "return_at = now() - interval '300 days'", false], // the renter still has the car
    ["confirmed", "return_at = now() - interval '91 days'", true], // nobody wrote down how it ended
    ["confirmed", "return_at = now() - interval '89 days'", false],
  ])("%s, %s: old is %s", async (status, change, isOld) => {
    const id = await book(db, shop, "2020-01-01 08:00+08", "2020-01-02 08:00+08", { id_photo_path: photo(), returned_at: "2026-12-20" });
    await db.query(`update bookings set status = '${status}', ${change} where id = $1`, [id]);
    expect(await old()).toEqual(isOld ? [id] : []);
  });

  test("only an old one can be marked as deleted, and only by our server", async () => {
    const [gone, kept] = [await book(db, shop, "2020-01-01", "2020-01-02", { id_photo_path: photo() }), await book(db, shop, "2027-01-01", "2027-01-02", { id_photo_path: photo() })];
    await asServer(() => db.query("select id_photos_removed($1)", [[gone, kept]]));
    const { rows } = await db.query("select id, id_photo_path is null as gone, id_photo_deleted_at is not null as noted from bookings where business_id = $1", [shop.business]);
    expect(Object.fromEntries(rows.map((row) => [row.id, [row.gone, row.noted]]))).toEqual({ [gone]: [true, true], [kept]: [false, false] });
    expect(await old()).toEqual([]);
    for (const call of ["old_id_photos(1)", "id_photos_removed('{}')", "shops_to_delete()", "old_accounts()", `delete_shop('${shop.business}')`])
      for (const user of [null, shop.owner])
        expect(await refused(() => as(user, () => db.query(`select * from ${call}`)))).toMatch(/^permission denied for function/);
  });
});

describe("closing a shop", () => {
  const close = (user = shop.owner) => as(user, () => db.query("select close_shop()"));
  const reopen = (user = shop.owner) => as(user, () => db.query("select reopen_shop()"));
  const page = async () => (await as(null, () => db.query("select * from shop_page('test-launch')"))).rows.length;
  const past = (more: Record<string, unknown>) => book(db, shop, "2026-11-01 08:00+08", "2026-11-02 08:00+08", more);

  test("only the owner can, and only their own", async () => {
    expect(await refused(() => close(shop.admin))).toBe("not_allowed");
    expect(await refused(() => as(null, () => db.query("select close_shop()")))).toMatch(/^permission denied/);
    await close();
    expect(await status()).toBe("cancelled");
    expect((await one("select status from subscriptions where business_id = $1", [other.business])).status).toBe("trial");
    expect(await refused(() => reopen(shop.admin))).toBe("not_allowed");
  });

  test("turns the booking page off, and nothing can be changed. Looking still works", async () => {
    await past({ status: "completed" });
    await close();
    expect(await page()).toBe(0);
    await as(shop.owner, async () => {
      expect((await db.query("update businesses set name = 'New' returning id")).rows).toEqual([]);
      expect((await db.query("update vehicles set seats = 4 returning id")).rows).toEqual([]);
      expect((await db.query("select * from bookings")).rows).toHaveLength(1);
      expect((await db.query("select * from vehicles")).rows).toHaveLength(2);
    });
    expect(await refused(() => as(shop.owner, () => db.query("select * from start_payment('starter', 'monthly', 0, 499)")))).toBe("shop_closed");
  });

  test.each(["held", "payment_submitted", "confirmed", "active"])("not while a booking is %s", async (value) => {
    await book(db, shop, "2027-03-01 08:00+08", "2027-03-02 08:00+08", { status: value, hold_expires_at: "2027-02-01" });
    expect(await refused(() => close())).toBe("has_bookings");
  });

  test("not while renters wait for the shop", async () => {
    const id = await past({ status: "completed", security_deposit: 3000 });
    await db.query("insert into payments (booking_id, type, method, amount) values ($1, 'deposit', 'cash', 3000)", [id]);
    expect(await refused(() => close())).toBe("owes_renters");
    await db.query("update bookings set deposit_returned_at = now() where id = $1", [id]);
    const cancelled = await past({ status: "cancelled", refund_due: 500 });
    expect(await refused(() => close())).toBe("owes_renters");
    await db.query("update bookings set refund_due = 0, receipt_sent_at = now() where id = $1", [cancelled]);
    expect(await refused(() => close())).toBe("owes_renters");
    await db.query("update bookings set receipt_checked_at = now() where id = $1", [cancelled]);
    await past({ status: "completed", vehicle_id: shop.car2, grand_total: 1500 }); // a balance that never came is the shop's own loss
    await close();
  });

  test("not while a payment for the plan is open", async () => {
    await db.query("delete from memberships where user_id = $1", [shop.admin]);
    await as(shop.owner, () => db.query("select * from start_payment('starter', 'monthly', 0, 499)"));
    expect(await refused(() => close())).toBe("payment_open");
  });

  test.each([
    ["a free trial that still runs", "trial_ends_at = now() + interval '3 days'", "trial"],
    ["a trial that is over", "trial_ends_at = now() - interval '1 day'", "locked"],
    ["a paid month that still runs", "current_period_start = now() - interval '5 days', current_period_end = now() + interval '25 days'", "active"],
    ["a paid month that is over", "current_period_start = now() - interval '35 days', current_period_end = now() - interval '5 days'", "locked"],
    ["the next month was paid too", "current_period_start = now() - interval '35 days', current_period_end = now() - interval '5 days', next_period_paid = true", "active"],
  ])("opening again: %s", async (_, change, expected) => {
    await close();
    await set(change);
    await reopen();
    expect(await status()).toBe(expected);
    expect(await one("select closed_at from subscriptions where business_id = $1", [shop.business])).toEqual({ closed_at: null });
    await reopen(); // twice does no harm
    expect(await status()).toBe(expected);
  });

  test("closing and opening is no way around a lock by RentaKo", async () => {
    await set("status = 'locked', lock_reason = 'Fake cars'");
    await close();
    await reopen();
    expect(await one("select status, lock_reason from subscriptions where business_id = $1", [shop.business])).toEqual({ status: "locked", lock_reason: "Fake cars" });
  });

  test("time goes by without changing a closed shop", async () => {
    await close();
    await set("trial_ends_at = now() - interval '30 days'");
    await db.query("select private.move_subscriptions()");
    expect(await status()).toBe("cancelled");
  });

  test("everything goes after 90 days, except what RentaKo earned", async () => {
    await past({ status: "completed" });
    await block(db, shop, "2026-10-01", "2026-10-02");
    await db.query(
      `insert into invoices (business_id, subscription_id, amount, description, status, paid_at, plan_id, billing_cycle, extra_vehicles, kind)
       select business_id, id, 1599, 'Business plan', 'paid', now(), 'business', 'monthly', 0, 'period' from subscriptions where business_id = any($1)`,
      [[shop.business, other.business]],
    );
    const remove = () => asServer(() => db.query("select delete_shop($1)", [shop.business]));
    const due = () => asServer(async () => (await db.query("select * from shops_to_delete()")).rows.map((row) => row.shop));
    expect(await refused(remove)).toBe("not_allowed"); // open
    await close();
    await set("closed_at = now() - interval '89 days'");
    expect(await due()).toEqual([]);
    expect(await refused(remove)).toBe("not_allowed"); // too early
    await set("closed_at = now() - interval '91 days'");
    expect(await due()).toEqual([shop.business]);
    await remove();
    for (const table of ["businesses where id", "bookings where business_id", "vehicles where business_id", "memberships where business_id", "invoices where business_id", "date_blocks where business_id"])
      expect((await one(`select count(*)::int as n from ${table} = $1`, [shop.business])).n).toBe(0);
    expect((await one("select count(*)::int as n from vehicles where business_id = $1", [other.business])).n).toBe(2);
    expect((await db.query("select shop_name, amount from private.old_payments")).rows).toContainEqual({ shop_name: "Test shop", amount: "1599.00" });
    // the people can start a new shop
    await as(shop.owner, () => db.query("select create_shop('New shop', 'test-launch-new', 'Davao')"));
  });
});

test("logins without a shop go after 90 days without use", async () => {
  const add = async (created: string, seen: string | null) => {
    const id = randomUUID();
    await db.query(
      `insert into auth.users (id, email, created_at, last_sign_in_at)
       values ($1, $2, now() - $3::interval, now() - $4::interval)`,
      [id, `${id}@test.local`, created, seen],
    );
    return id;
  };
  const [never, longAgo, lately, young, busy, boss] = [
    await add("91 days", null), await add("300 days", "91 days"), await add("300 days", "89 days"),
    await add("89 days", null), await add("300 days", "200 days"), await add("300 days", "200 days"),
  ];
  // still logged in on a phone
  await db.query("insert into auth.sessions (id, user_id, created_at, updated_at) values ($1, $2, now() - interval '200 days', now())", [randomUUID(), busy]);
  await db.query("insert into super_admins (user_id) values ($1)", [boss]);
  await db.query("update auth.users set created_at = now() - interval '1 year', last_sign_in_at = null where id = any($1)", [[shop.owner, shop.admin]]);
  const old = await asServer(async () => (await db.query("select account from old_accounts()")).rows.map((row) => row.account));
  expect(old).toEqual(expect.arrayContaining([never, longAgo]));
  for (const kept of [lately, young, busy, boss, shop.owner, shop.admin]) expect(old).not.toContain(kept);
});

test("a renter reserves while the owner closes the shop: never a booking in a closed shop", () =>
  withSavedShop(async (c, saved) => {
    const { rows } = await c.query("select slug from businesses where id = $1", [saved.business]);
    const claims = JSON.stringify({ sub: saved.owner, role: "authenticated" });
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      await c.query("update subscriptions set status = 'trial', closed_at = null, trial_ends_at = now() + interval '9 days' where business_id = $1", [saved.business]);
      const both: [string, string] = [
        `select reserve_car('${rows[0].slug}', '${saved.car}', now() + interval '1 day', now() + interval '2 days', 'self_drive', 'in_town', 'Davao', 'Renter', '09190000001')`,
        `select set_config('request.jwt.claims', '${claims}', false); select close_shop()`,
      ];
      const why = reasons(await race(...(i % 2 ? both : ([both[1], both[0]] as [string, string]))));
      expect(why).toHaveLength(1);
      expect(["has_bookings", "shop_closed"]).toContain(why[0]);
      seen.add(why[0]);
      await c.query("delete from bookings where business_id = $1", [saved.business]);
    }
    expect(seen.size).toBeGreaterThan(0);
  }));

describe("how to reach RentaKo", () => {
  const contact = () => as(null, () => one("select * from rentako_contact()"));
  test("everyone can read it, only the RentaKo admin changes it", async () => {
    const boss = randomUUID();
    await db.query("insert into auth.users (id, email) values ($1, 'boss@test.local')", [boss]);
    await db.query("insert into super_admins (user_id) values ($1)", [boss]);
    const values = ["https://m.me/rentako", "hello@rentako.test", "RentaKo Online Services", "Davao City"];
    const save = (user: string, use: (string | null)[] = values) => as(user, () => db.query("select admin_save_contact($1, $2, $3, $4)", use));
    expect(await refused(() => save(shop.owner))).toBe("not_allowed");
    await save(boss);
    expect(await contact()).toEqual({ messenger_url: values[0], email: values[1], company: values[2], address: values[3] });
    await save(boss, [null, null, null, null]);
    expect(await contact()).toEqual({ messenger_url: null, email: null, company: null, address: null });
    expect(await refused(() => save(boss, ["javascript:alert(1)", null, null, null]))).toBe("contact_messenger_url_check");
    expect(await refused(() => as(boss, () => db.query("update private.contact set email = null")))).toMatch(/^permission denied/);
  });
});
