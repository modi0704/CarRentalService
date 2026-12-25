import { createHmac } from "node:crypto";
import { describe, expect, test } from "vitest";
import { planNews, type Status } from "@/lib/billing/news";
import { changeLink, extraNeeded, people, planPrice, room, type Plan } from "@/lib/billing/plans";
import { checkoutsIn, isFromPayMongo } from "@/lib/billing/signature";
import { payWith } from "@/lib/billing/words";

const starter: Plan = {
  id: "starter",
  name: "Starter",
  vehicle_limit: 3,
  price_monthly: 499,
  price_annual: 4990,
  extra_vehicle_price_monthly: 200,
  extra_vehicle_price_annual: 2000,
  max_admin_users: 1,
  features: {},
};
const premium = { ...starter, vehicle_limit: null, extra_vehicle_price_monthly: null, extra_vehicle_price_annual: null, max_admin_users: null };

describe("prices", () => {
  test("a plan, extra cars and a founding shop's own price", () => {
    expect(planPrice(starter, "monthly")).toBe(499);
    expect(planPrice(starter, "monthly", 2)).toBe(899);
    expect(planPrice(starter, "annual", 2)).toBe(8990);
    expect(planPrice(starter, "monthly", 1, 399)).toBe(599);
    expect(planPrice(starter, "annual", 0, 399)).toBe(3990);
    expect(planPrice(premium, "monthly", 5)).toBe(499);
  });

  test("how many extra cars are needed", () => {
    expect([2, 3, 5].map((cars) => extraNeeded(starter, cars))).toEqual([0, 0, 2]);
    expect(extraNeeded(premium, 50)).toBe(0);
  });

  test("words and links", () => {
    expect([room(8), room(null)]).toEqual(["Room for 8 cars", "No car limit"]);
    expect([people(1), people(5), people(null)]).toEqual([
      "For 1 person, the owner",
      "Up to 5 people in your team",
      "No limit on people in your team",
    ]);
    expect(changeLink("growth", "annual")).toBe("/dashboard/plan/change?plan=growth&cycle=annual");
    expect(changeLink("growth", "monthly", 0)).toBe("/dashboard/plan/change?plan=growth&cycle=monthly&extra=0");
    expect([payWith("paymaya"), payWith("cash"), payWith("something"), payWith(null)]).toEqual([", with Maya", ", in cash", "", ""]);
  });
});

describe("messages from PayMongo", () => {
  const body = '{"data":{"attributes":{"data":{"id":"cs_abc123"}}}}';
  const sign = (text: string, secret = "whsk_test") => createHmac("sha256", secret).update(`1700000000.${text}`).digest("hex");
  const check = (header: string | null, text = body) => isFromPayMongo(header, text, "whsk_test");

  test("a real signature, for a test or a live account", () => {
    expect(check(`t=1700000000,te=${sign(body)},li=`)).toBe(true);
    expect(check(`t=1700000000,te=,li=${sign(body)}`)).toBe(true);
  });

  test.each([
    ["no signature", null],
    ["an empty one", ""],
    ["nothing after the time", "t=1700000000,te=,li="],
    ["no time", `te=${sign(body)}`],
    ["another time", `t=1700000001,te=${sign(body)},li=`],
    ["another secret", `t=1700000000,te=${sign(body, "other")},li=`],
    ["too short", `t=1700000000,te=${sign(body).slice(0, 20)},li=`],
    ["not even a signature", "t=1700000000,te=zzzz,li=zzzz"],
  ])("refuses %s", (_, header) => expect(check(header)).toBe(false));

  test("refuses a changed message", () => expect(check(`t=1700000000,te=${sign(body)},li=`, `${body} `)).toBe(false));

  test("finds the payment page wherever it is", () => {
    expect(checkoutsIn(body)).toEqual(["cs_abc123"]);
    expect(checkoutsIn('{"id": "cs_a", "again": "cs_a", "other": "cs_b", "text": "see cs_c"}')).toEqual(["cs_a", "cs_b"]);
    expect(checkoutsIn("{}")).toEqual([]);
  });
});

describe("what the shop has to know", () => {
  const now = new Date("2026-12-25T04:00:00Z");
  const status = (changes: Partial<Status>): Status => ({
    status: "active",
    trial_ends_at: "2026-12-01T04:00:00Z",
    current_period_end: "2027-01-25T04:00:00Z",
    grace_ends_at: null,
    next_period_paid: false,
    billing_cycle: "monthly",
    pending_billing_cycle: null,
    lock_reason: null,
    ...changes,
  });

  test("nothing while there is nothing to do", () => {
    expect(planNews(status({}), now)).toBeUndefined();
    expect(planNews(status({ status: "trial", trial_ends_at: "2026-12-30T04:01:00Z" }), now)).toBeUndefined();
    expect(planNews(status({ current_period_end: "2026-12-27T04:00:00Z", next_period_paid: true }), now)).toBeUndefined();
    expect(planNews(status({ status: "cancelled" }), now)).toBeUndefined();
  });

  test("the trial ends in 5 days or less", () =>
    expect(planNews(status({ status: "trial", trial_ends_at: "2026-12-30T04:00:00Z", current_period_end: null }), now)).toMatchObject({
      look: "soon",
      title: "Your free trial ends on Dec 30, 2026",
      button: "Choose a plan",
    }));

  test("the next month or year can be paid 7 days before", () => {
    const soon = { current_period_end: "2027-01-01T04:00:00Z" };
    expect(planNews(status(soon), now)).toMatchObject({ look: "soon", text: "You can pay for the next month now." });
    expect(planNews(status({ ...soon, pending_billing_cycle: "annual" }), now)?.text).toBe("You can pay for the next year now.");
  });

  test("not paid, then locked", () => {
    const due = { status: "past_due", grace_ends_at: "2027-01-01T06:30:00Z" } as const;
    expect(planNews(status({ ...due, current_period_end: "2026-12-25T04:00:00Z" }), now)).toMatchObject({
      look: "due",
      title: "Your plan ended on Dec 25, 2026",
      text: "Pay before Jan 1, 2027, 2:30 PM. After that your shop is locked.",
      button: "Pay now",
    });
    expect(planNews(status({ ...due, current_period_end: null }), now)).toMatchObject({
      title: "Your free trial has ended",
      button: "Choose a plan",
    });
    expect(planNews(status({ status: "locked" }), now)).toMatchObject({ look: "locked", title: "Your shop is locked" });
    expect(planNews(status({ status: "locked", lock_reason: "Fake shop." }), now)).toMatchObject({
      title: "RentaKo locked your shop",
      text: "Reason: Fake shop. Message RentaKo to open it again.",
      button: null,
    });
  });
});
