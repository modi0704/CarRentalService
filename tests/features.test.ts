import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { features, featuresOf } from "@/lib/billing/plans";
import { branchText } from "@/lib/booking/branch";
import { formatPeso } from "@/lib/money";
import { bounds, periodName, readPeriod, rentedText, roundTop, share } from "@/lib/reports/period";
import { buttonColors, contrast, isTooLight, lookOf, mainColors, rentako } from "@/lib/shop/look";
import { branchSchema, colorsSchema } from "@/lib/shop/schemas";

const css = readFileSync("src/app/globals.css", "utf8");
const token = (name: string) => css.match(new RegExp(`--color-${name}: (#[0-9a-f]{6});`))![1];
const look = (main: string | null, button: string | null = null) => {
  const colors = lookOf(main, button) as Record<string, string>;
  return Object.fromEntries(Object.entries(colors).map(([name, color]) => [name.replace("--color-", ""), color]));
};

describe("a shop's own colors", () => {
  // Every kind of color, from very light to very dark.
  const steps = ["00", "33", "66", "99", "cc", "ff"];
  const many = [
    ...steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`))),
    ...Object.keys(mainColors),
    ...Object.keys(buttonColors),
  ];

  test("words are easy to read on every color", () => {
    for (const color of many) {
      const of = look(color);
      const pairs = [
        [of["brand-text"], of.brand],
        [of["button-text"], of.button],
        [of["button-text"], of["button-pressed"]],
        [of["brand-strong"], "#ffffff"],
        [of["brand-strong"], of["brand-soft"]],
        [of["brand-strong"], token("page")],
        [token("ink"), of["brand-soft"]],
      ];
      for (const [words, on] of pairs) expect(contrast(words, on), `${color}: ${words} on ${on}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(of.step, of.brand), `${color} step`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(of.step, of["step-left"]), `${color} steps left`).toBeGreaterThan(2);
      expect(contrast(of.button, of["button-pressed"]), `${color} pressed`).toBeGreaterThan(1.04);
    }
  });

  test("the picked color stays as it is, or changes so little that nobody sees it", () => {
    for (const color of [...Object.keys(mainColors), ...Object.keys(buttonColors)])
      expect(contrast(look(color).brand, color), color).toBeLessThan(1.15);
    expect(look("#0f766e").brand).toBe("#0f766e");
  });

  test("the button follows the main color, unless it has its own", () => {
    expect(look("#0f766e").button).toBe("#0f766e");
    expect(look("#0f766e", "#ffcb2e")).toMatchObject({ button: "#ffcb2e", "button-text": token("ink") });
    expect(Object.keys(look(null, "#b42318"))).toEqual(["button", "button-text", "button-pressed", "step", "step-left"]);
    expect(look(null)).toEqual({});
  });

  test("the RentaKo colors here are the ones on the page", () => {
    expect(rentako).toEqual({ main: token("brand"), button: token("button") });
  });

  test("the form", () => {
    const read = (brand_color: string, brand_button_color = "") => colorsSchema.safeParse({ brand_color, brand_button_color });
    expect(read("").data).toEqual({ brand_color: null, brand_button_color: null });
    expect(read("#0F766E", "#FFCB2E").data).toEqual({ brand_color: "#0f766e", brand_button_color: "#ffcb2e" });
    expect(read("#ffffff").success).toBe(false);
    expect(read("#fdf6d8").success).toBe(false);
    for (const wrong of ["red", "#fff", "#0f766e;}", "url(x)"]) expect(read(wrong).success, wrong).toBe(false);
    for (const color of [...Object.keys(mainColors), ...Object.keys(buttonColors)]) expect(isTooLight(color), color).toBe(false);
  });
});

describe("report periods", () => {
  test("reads a month or a year, never one that still has to come", () => {
    const read = (typed: unknown) => readPeriod(typed, "2026-12");
    expect(["2026-11", "2026", "2025-01"].map(read)).toEqual(["2026-11", "2026", "2025-01"]);
    for (const wrong of ["2027", "2027-01", "2026-13", "2026-1", "hello", "", undefined, ["2026"]]) expect(read(wrong)).toBe("2026-12");
    expect(readPeriod("2026", "2026-01")).toBe("2026");
  });

  test("starts and ends at midnight in Manila", () => {
    const of = (period: string) => Object.values(bounds(period)).map((date) => date.toISOString());
    expect(of("2026-12")).toEqual(["2026-11-30T16:00:00.000Z", "2026-12-31T16:00:00.000Z"]);
    expect(of("2026")).toEqual(["2025-12-31T16:00:00.000Z", "2026-12-31T16:00:00.000Z"]);
    expect(["2026-12", "2026"].map(periodName)).toEqual(["December 2026", "2026"]);
  });

  test("the line on top of the chart", () => {
    expect([0, -5, 1, 900, 1000, 1001, 2100, 24_999, 60_000].map(roundTop)).toEqual([0, 0, 1, 1000, 1000, 1200, 2500, 25_000, 60_000]);
  });

  test("words and shares", () => {
    expect(rentedText(3.46, 24.4)).toBe("Rented 3.5 of 24 days");
    expect(rentedText(128, 358.6)).toBe("Rented 128 of 359 days");
    expect(rentedText(9.98, 9.98)).toBe("Rented 10 of 10 days");
    expect(rentedText(0, 0.4)).toBe("In use for less than a day");
    expect([share(5, 10), share(11, 10), share(1, 0)]).toEqual([0.5, 1, 0]);
    expect([-500, 1250.5, 3600, 0, 0.05, 1999.999].map(formatPeso)).toEqual(["-₱500", "₱1,250.50", "₱3,600", "₱0", "₱0.05", "₱2,000"]);
  });
});

test("branches", () => {
  expect(branchSchema.safeParse({ name: " Butuan ", address: "" }).data).toEqual({ name: "Butuan", address: null });
  expect(branchSchema.safeParse({ name: "B", address: "x" }).error?.issues).toHaveLength(2);
  expect(branchText({ branch_name: "Butuan", branch_address: "J.C. Aquino Ave" })).toBe("Butuan, J.C. Aquino Ave");
  expect(branchText({ branch_name: null, branch_address: null })).toBe("");
});

test("plan features keep the order of the list", () => {
  expect(featuresOf({ features: { multi_branch: true, advanced_reports: true, other: true } })).toEqual(["advanced_reports", "multi_branch"]);
  expect(Object.keys(features)).toHaveLength(4);
});
