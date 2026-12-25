import { describe, expect, test } from "vitest";
import { lanes, place } from "@/lib/calendar/lanes";
import { daysOf, formatMonth, moveMonth, weekday } from "@/lib/date";

const bar = (from: number, until: number) => ({ from, until });

describe("bars on the calendar", () => {
  test("one line when nothing overlaps, also when one starts as the other ends", () => {
    expect(lanes([bar(5, 8), bar(1, 5), bar(8, 9)])).toEqual([[bar(1, 5), bar(5, 8), bar(8, 9)]]);
    expect(lanes([])).toEqual([]);
  });

  test("a late car gets a second line for its next booking", () => {
    expect(lanes([bar(1, 6), bar(5, 8), bar(8, 9)])).toEqual([[bar(1, 6), bar(8, 9)], [bar(5, 8)]]);
  });

  test("a bar never sticks out of the month", () => {
    expect(place(bar(25, 50), bar(0, 100))).toEqual({ left: "25%", width: "25%" });
    expect(place(bar(-10, 20), bar(0, 100))).toEqual({ left: "0%", width: "20%" });
    expect(place(bar(90, 200), bar(0, 100))).toEqual({ left: "90%", width: "10%" });
  });
});

test("months", () => {
  expect(formatMonth("2026-12")).toBe("December 2026");
  expect([moveMonth("2026-12", 1), moveMonth("2027-01", -1)]).toEqual(["2027-01", "2026-12"]);
  expect([daysOf("2028-02").length, daysOf("2027-02").length, daysOf("2026-12").at(-1)]).toEqual([29, 28, "2026-12-31"]);
  expect(weekday("2026-12-27")).toBe(0);
});
