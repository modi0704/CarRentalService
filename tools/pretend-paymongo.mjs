// A pretend PayMongo for this PC, so plans can be "paid" without an account or real money.
// It answers like PayMongo's Checkout does and sends the same signed message to RentaKo.
// Runs only when .env.local points PAYMONGO_API_URL at this PC.
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "node:process";

const settings = fileURLToPath(new URL("../.env.local", import.meta.url));
if (existsSync(settings)) loadEnvFile(settings);
const { PAYMONGO_API_URL = "", PAYMONGO_SECRET_KEY, PAYMONGO_WEBHOOK_SECRET, SITE_URL } = process.env;
const here = URL.parse(PAYMONGO_API_URL);
if (here?.hostname !== "127.0.0.1" && here?.hostname !== "localhost") process.exit(0); // a real account is used

const file = join(tmpdir(), "rentako-pretend-paymongo.json");
const pages = new Map(existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : []);
const save = () => writeFileSync(file, JSON.stringify([...pages]));
const id = (kind) => `${kind}_${randomBytes(12).toString("hex")}`;
const safe = (text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const pesos = (page) => `₱${(page.attributes.line_items[0].amount / 100).toLocaleString("en-PH")}`;

async function tell(page) {
  const event = { data: { id: id("evt"), type: "event", attributes: { type: "checkout_session.payment.paid", livemode: false, data: page } } };
  const body = JSON.stringify(event);
  const time = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", PAYMONGO_WEBHOOK_SECRET).update(`${time}.${body}`).digest("hex");
  for (const wait of [0, 2000, 5000, 15_000]) {
    await new Promise((go) => setTimeout(go, wait));
    const answer = await fetch(`${SITE_URL}/api/paymongo`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Paymongo-Signature": `t=${time},te=${signature},li=` },
      body,
    }).catch(() => null);
    if (answer?.ok) return;
  }
}

const html = (title, inside) => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>body{font:16px/1.5 system-ui;max-width:24rem;margin:2rem auto;padding:0 1rem;color:#222}
button,a{display:block;box-sizing:border-box;width:100%;min-height:48px;margin:.5rem 0;padding:.7rem;border:1px solid #888;
border-radius:8px;background:#fff;font:inherit;text-align:center;color:inherit}strong{font-size:1.6rem}</style>
<p>Test payment page. No real money.</p>${inside}</html>`;

const payPage = (page, note = "") =>
  html("Test payment", `<p>${safe(page.attributes.line_items[0].name)}<br><strong>${pesos(page)}</strong></p>${note && `<p>${note}</p>`}
<form method="post"><button name="how" value="gcash">Pay with GCash</button><button name="how" value="paymaya">Pay with Maya</button>
<button name="how" value="card">Pay with a card</button><button name="how" value="fail">Let the payment fail</button>
<button name="how" value="leave">Pay, then close the page</button></form><a href="${safe(page.attributes.cancel_url)}">Go back without paying</a>`);

createServer(async (request, response) => {
  const send = (status, body, headers = {}) => response.writeHead(status, headers).end(body);
  const json = (status, body) => send(status, JSON.stringify(body), { "Content-Type": "application/json" });
  const problem = (status, code) => json(status, { errors: [{ code, detail: code }] });
  let body = "";
  for await (const part of request) body += part;

  const { pathname } = new URL(request.url, PAYMONGO_API_URL);
  const [, start, name, key, extra] = pathname.split("/");
  const page = pages.get(start === "pay" ? name : key);

  if (start === "pay") {
    const show = (status, text) => send(status, text, { "Content-Type": "text/html; charset=utf-8" });
    if (!page) return show(404, html("Not found", "<p>This page doesn't exist.</p>"));
    if (page.attributes.status === "expired") return show(200, html("Closed", "<p>This payment page is closed.</p>"));
    if (page.attributes.payments.length) return show(200, html("Paid", "<p>This is paid already.</p>"));
    const how = new URLSearchParams(body).get("how");
    if (request.method !== "POST") return show(200, payPage(page));
    if (how === "fail") return show(200, payPage(page, "The payment failed. Nothing was charged. You can try again."));
    const { amount } = page.attributes.line_items[0];
    page.attributes.payments.push({
      id: id("pay"),
      type: "payment",
      attributes: { amount, currency: "PHP", status: "paid", source: { type: how === "leave" ? "gcash" : how } },
    });
    save();
    void tell(page);
    if (how === "leave") return show(200, html("Paid", "<p>Paid. You can close this page.</p>"));
    return send(303, "", { Location: page.attributes.success_url });
  }

  const login = Buffer.from((request.headers.authorization ?? "").replace("Basic ", ""), "base64").toString();
  if (login !== `${PAYMONGO_SECRET_KEY}:`) return problem(401, "authentication_invalid");
  if (name !== "checkout_sessions") return problem(404, "resource_not_found");
  if (request.method === "POST" && !key) {
    const asked = JSON.parse(body).data.attributes;
    const once = request.headers["idempotency-key"];
    const before = once && [...pages.values()].find((one) => one.once === once);
    if (before) return json(200, { data: before });
    if (!(asked.line_items[0].amount >= 2000)) return problem(400, "parameter_below_minimum");
    const made = { id: id("cs"), type: "checkout_session", once, attributes: { ...asked, status: "active", payments: [] } };
    made.attributes.checkout_url = `${here.origin}/pay/${made.id}`;
    pages.set(made.id, made);
    save();
    return json(200, { data: made });
  }
  if (!page) return problem(404, "resource_not_found");
  if (extra === "expire") {
    if (page.attributes.payments.length || page.attributes.status === "expired") return problem(400, "resource_processed_state");
    page.attributes.status = "expired";
    save();
  }
  return json(200, { data: page });
})
  .on("error", (problem) => {
    console.log(`No test payments: ${problem.message}`);
    process.exit(0);
  })
  .listen(Number(here.port || 80), "127.0.0.1", () => console.log(`Test payments: ${here.origin} (no real money)`));
