// Gives an account the right to look after all shops, or takes it away again.
// There is no button for this in the app on purpose. It needs the secret key in .env.local.
//   node tools/make-admin.mjs you@example.com
//   node tools/make-admin.mjs you@example.com remove
import { createInterface } from "node:readline/promises";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

try {
  loadEnvFile(fileURLToPath(new URL("../.env.local", import.meta.url)));
} catch {
  // the settings can also come from the computer itself
}
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
const stop = (why) => {
  console.log(`\n  ${why}\n`);
  process.exit(1);
};
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) stop("SUPABASE_URL or SUPABASE_SECRET_KEY is missing in .env.local.");

let [email, what] = process.argv.slice(2);
if (!email) {
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  email = await ask.question("  Email of the RentaKo account: ");
  ask.close();
}
email = email.trim().toLowerCase();

const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
let user;
for (let page = 1; !user; page++) {
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) stop(`Can't reach the database. Is RentaKo running? (${error.message})`);
  user = data.users.find((one) => one.email === email);
  if (data.users.length < 1000) break;
}
if (!user) stop(`No account uses ${email}. Sign up with it first, then try again.`);
if (!user.email_confirmed_at) stop(`${email} isn't confirmed yet. Open the link in the email first.`);

const table = supabase.from("super_admins");
const { error } =
  what === "remove" ? await table.delete().eq("user_id", user.id) : await table.upsert({ user_id: user.id }, { ignoreDuplicates: true });
if (error) stop(`That didn't work: ${error.message}`);
console.log(
  what === "remove"
    ? `\n  ${email} isn't a RentaKo admin anymore.\n`
    : `\n  Done. Log in as ${email}, then open More > RentaKo admin, or ${process.env.SITE_URL ?? ""}/admin\n`,
);
