// Shared by the tests that check the rules inside the database.
// Everything runs in a transaction that is undone, so no data is left behind.
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";

export const url = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
export const db = new Client({ connectionString: url });

export type Shop = { owner: string; admin: string; business: string; car: string; car2: string };

export async function makeShop(c: Client, slug: string): Promise<Shop> {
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
export const book = (c: Client, shop: Shop, from: string, to: string, more: Record<string, unknown> = {}) => {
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
export const block = (c: Client, shop: Shop, from: string, to: string) =>
  c.query(
    "insert into date_blocks (business_id, vehicle_id, start_at, end_at, reason) values ($1, $2, $3, $4, 'maintenance')",
    [shop.business, shop.car, from, to],
  );

/** Runs something that must fail and lets the transaction go on. */
export async function refused(run: () => Promise<unknown>) {
  await db.query("savepoint s");
  const error = await run().then(
    () => null,
    (e) => e,
  );
  await db.query("rollback to savepoint s");
  return error?.constraint ?? error?.message ?? null;
}

async function withRole<T>(role: string, claims: Record<string, string>, run: () => Promise<T>) {
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role, ...claims })]);
  await db.query(`set local role ${role}`);
  const result = await run(); // if this is refused, "refused" also puts the role back
  await db.query("reset role");
  return result;
}
/** Null is a visitor without an account. "aal2" means this login also gave the code from a phone. */
export const as = <T>(user: string | null, run: () => Promise<T>, aal = "aal2") =>
  user ? withRole("authenticated", { sub: user, aal }, run) : withRole("anon", {}, run);
/** Our own server, with the secret key. */
export const asServer = <T>(run: () => Promise<T>) => withRole("service_role", {}, run);
export const count = async (table: string) => Number((await db.query(`select count(*) from ${table}`)).rows[0].count);

beforeAll(() => db.connect());
afterAll(() => db.end());
beforeEach(() => db.query("begin"));
afterEach(() => db.query("rollback"));

/** Two people doing something at the same moment. This needs saved data, which is removed afterwards. */
export async function race(first: string, second: string) {
  const clients = [0, 1].map(() => new Client({ connectionString: url }));
  await Promise.all(clients.map((c) => c.connect()));
  try {
    return await Promise.allSettled([first, second].map((sql, i) => clients[i].query(sql)));
  } finally {
    await Promise.all(clients.map((c) => c.end()));
  }
}
export async function withSavedShop(run: (c: Client, shop: Shop) => Promise<void>) {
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
export const reasons = (results: PromiseSettledResult<unknown>[]) =>
  results.flatMap((r) => (r.status === "rejected" ? [r.reason.message] : []));
