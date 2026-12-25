// Makes .env.local on a new computer, with the keys of the database on that computer.
// "Start RentaKo.cmd" runs it every time. It never changes a file that is already there.
//   node tools/first-start.mjs
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const file = ".env.local";
if (existsSync(file)) process.exit(0);

const shown = execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "status", "-o", "env"]).toString();
const key = (name) => {
  const found = shown.match(new RegExp(`^${name}="?([^"\\r\\n]+)`, "m"))?.[1];
  if (!found) throw new Error(`The database didn't show its ${name}.`);
  return found;
};
const values = {
  SUPABASE_PUBLISHABLE_KEY: key("PUBLISHABLE_KEY"),
  SUPABASE_SECRET_KEY: key("SECRET_KEY"),
  CRON_SECRET: randomBytes(32).toString("base64url"),
};
const text = readFileSync(".env.example", "utf8")
  .replace("# Copy this file to .env.local and fill it in. Never put real keys in the code.\n", "# Only for this computer. It never goes to GitHub.\n")
  .replace(/^([A-Z_]+)=$/gm, (line, name) => (name in values ? `${name}=${values[name]}` : line));
writeFileSync(file, text);
console.log("This computer is ready for RentaKo.");
