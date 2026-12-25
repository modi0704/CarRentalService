import { inflateRawSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import { addressIn, connectionOf } from "@/lib/connection";
import { excelFile, letters } from "@/lib/export/excel";
import { deletedOn } from "@/lib/keep";

describe("where a visit comes from", () => {
  test.each([
    ["203.0.113.7", "203.0.113.7"],
    ["203.0.113.7, 10.0.0.1", "203.0.113.7"],
    ["::ffff:203.0.113.7", "203.0.113.7"],
    ["2001:DB8::1", "2001:db8::1"],
    ["", null],
    [null, null],
    ["unknown", null],
    ["<script>", null],
    ["1".repeat(60), null],
  ])("%s is %s", (header, address) => expect(addressIn(header)).toBe(address));

  test("one home or phone with many long addresses is one connection", () => {
    expect(connectionOf("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2");
    expect(connectionOf("2001:0db8:0001:0002:ffff:1:2:3")).toBe("2001:db8:1:2");
    expect(connectionOf("2001:db8::1")).toBe("2001:db8:0:0");
    expect(connectionOf("::1")).toBe("0:0:0:0");
    expect(connectionOf("2001:db8:1:3::1")).not.toBe(connectionOf("2001:db8:1:2::1"));
    expect(connectionOf("203.0.113.7")).toBe("203.0.113.7");
  });
});

describe("the Excel file", () => {
  /** Reads the files in a zip by its list at the end, like Excel does. */
  const open = (zip: Buffer) => {
    const files: Record<string, string> = {};
    let at = zip.readUInt32LE(zip.length - 6);
    for (let i = zip.readUInt16LE(zip.length - 12); i > 0; i--) {
      const [size, long] = [zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28)];
      const place = zip.readUInt32LE(at + 42);
      const start = place + 30 + long;
      files[zip.toString("utf8", at + 46, at + 46 + long)] = inflateRawSync(zip.subarray(start, start + size)).toString();
      at += 46 + long;
    }
    return files;
  };
  const sheet = (...row: Parameters<typeof excelFile>[0][number]["rows"][number]) =>
    open(excelFile([{ name: "One", columns: row.map((_, i) => ({ title: `T${i}`, money: i === 1 })), rows: [row] }]))["xl/worksheets/sheet1.xml"];

  test("a name that looks like a formula stays a name", () => {
    const xml = sheet('=HYPERLINK("http://bad.test","Click")', 1);
    expect(xml).toContain('t="inlineStr"><is><t xml:space="preserve">=HYPERLINK(&quot;http://bad.test&quot;');
    expect(xml).not.toContain("<f>");
  });
  test("odd characters can't break the file", () => {
    expect(sheet("A&B <b> \u0000\u0008\ud800 Niño ₱ 🚗")).toContain("A&amp;B &lt;b&gt;  Niño ₱ 🚗");
  });
  test("numbers, dates in Manila time, and empty cells", () => {
    const xml = sheet("x", 1250.5, new Date("2026-12-27T00:00:00Z"), null, "");
    expect(xml).toContain('<c r="B2" s="2"><v>1250.5</v></c>');
    expect(xml).toMatch(/<c r="C2" s="3"><v>46383\.3333/); // Dec 27, 2026, 8:00 AM
    expect(xml).not.toContain('r="D2"');
    expect(xml).not.toContain('r="E2"');
  });
  test("columns after Z", () => expect([0, 25, 26, 27, 51, 52, 701, 702].map(letters)).toEqual(["A", "Z", "AA", "AB", "AZ", "BA", "ZZ", "AAA"]));
});

test("a closed shop is deleted 90 days later", () => expect(deletedOn("2026-12-25T00:00:00Z").toISOString()).toBe("2027-03-25T00:00:00.000Z"));
