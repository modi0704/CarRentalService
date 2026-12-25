import "server-only";
import { adminClient } from "./supabase/admin";

type Db = ReturnType<typeof adminClient>;
const buckets = ["renter-ids", "receipts", "vehicle-photos", "shop-assets"];

function must<T>({ data, error }: { data: T | null; error: { message: string } | null }, what: string) {
  if (error) throw new Error(`Clean-up, ${what}: ${error.message}`);
  return data as T;
}

/** The file goes first. If that fails, the booking still knows about it, and tomorrow it's tried again. */
async function oldIdPhotos(db: Db) {
  let removed = 0;
  for (let round = 0; round < 50; round++) {
    const old = must(await db.rpc("old_id_photos", { amount: 100 }), "old IDs");
    if (!old.length) break;
    must(await db.storage.from("renter-ids").remove(old.map((one) => one.path)), "removing IDs");
    must(await db.rpc("id_photos_removed", { bookings: old.map((one) => one.booking) }), "old IDs");
    removed += old.length;
  }
  return removed;
}

async function closedShops(db: Db) {
  const shops = must(await db.rpc("shops_to_delete"), "closed shops");
  for (const { shop } of shops) {
    for (const bucket of buckets) {
      const files = db.storage.from(bucket);
      for (;;) {
        const found = must(await files.list(shop, { limit: 1000 }), bucket);
        if (!found.length) break;
        const gone = must(await files.remove(found.map((file) => `${shop}/${file.name}`)), bucket);
        if (!gone.length) throw new Error(`Clean-up: files in ${bucket} of a closed shop can't be removed`);
      }
    }
    must(await db.rpc("delete_shop", { shop }), "deleting a closed shop");
  }
  return shops.length;
}

/** Logins without a shop that nobody used for 90 days, such as the ones of a deleted shop. */
async function oldAccounts(db: Db) {
  const accounts = must(await db.rpc("old_accounts"), "old accounts");
  for (const { account } of accounts) {
    const { error } = await db.auth.admin.deleteUser(account);
    if (error) throw new Error(`Clean-up, deleting an old account: ${error.message}`);
  }
  return accounts.length;
}

/** Runs once a day. Deletes what the Privacy Policy says is not kept. */
export async function cleanUp() {
  const db = adminClient();
  return { idPhotos: await oldIdPhotos(db), shops: await closedShops(db), accounts: await oldAccounts(db) };
}
