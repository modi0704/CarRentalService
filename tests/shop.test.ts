import { describe, expect, test } from "vitest";
import { pictureType } from "@/lib/picture-type";
import { toMobile } from "@/lib/rules";
import { createShopSchema, paymentsSchema, rulesSchema, toMessengerLink, toSlug } from "@/lib/shop/schemas";
import { teamCount } from "@/lib/shop/team-count";

test.each([
  ["Nena's Car Rental", "nenas-car-rental"],
  ["Niño & Sons  Rent-a-Car!", "nino-sons-rent-a-car"],
  ["A".repeat(39) + " B", "a".repeat(39)],
  ["***", ""],
])("link from shop name: %s", (name, slug) => expect(toSlug(name)).toBe(slug));

test.each([
  ["yourshop", "yourshop"],
  ["@your.shop", "your.shop"],
  ["m.me/yourshop", "yourshop"],
  ["https://m.me/yourshop?ref=x", "yourshop"],
  ["https://www.facebook.com/yourshop/", "yourshop"],
  ["https://m.facebook.com/yourshop?mibextid=abc", "yourshop"],
  ["https://www.facebook.com/profile.php?id=61550000000000", "61550000000000"],
  ["https://web.facebook.com/people/Your-Shop/61550000000000/", "61550000000000"],
  ["https://www.facebook.com/p/Your-Shop-61550000000000/", "61550000000000"],
  ["https://www.messenger.com/t/yourshop", "yourshop"],
])("Messenger link from %s", (input, page) => expect(toMessengerLink(input)).toBe(`https://m.me/${page}`));

test.each(["https://www.facebook.com/share/1AbCdEf/", "https://evil.example/x", "javascript:alert(1)", "my shop", "yourshop.com"])(
  "not a Messenger link: %s",
  (input) => expect(toMessengerLink(input)).toBeNull(),
);

test.each(["0917 123 4567", "+639171234567", "639171234567", "0917-123-4567"])("mobile number %s", (input) =>
  expect(toMobile(input)).toBe("09171234567"),
);

test("an empty link comes from the shop's name", () =>
  expect(createShopSchema.parse({ name: "Nena's Cars", slug: "", city: "Cotabato" }).slug).toBe("nenas-cars"));

describe("payment details", () => {
  const empty = {
    gcash_name: "", gcash_number: "", maya_name: "", maya_number: "",
    bank_name: "", bank_account_name: "", bank_account_number: "",
  };
  const errorsFor = (change: Partial<typeof empty>) =>
    paymentsSchema.safeParse({ ...empty, ...change }).error?.issues.map((i) => i.path[0]) ?? [];

  test("all empty is fine", () => expect(errorsFor({})).toEqual([]));
  test("name and number go together", () => {
    expect(errorsFor({ gcash_number: "09171234567" })).toEqual(["gcash_name"]);
    expect(errorsFor({ maya_name: "Ana Cruz" })).toEqual(["maya_number"]);
    expect(errorsFor({ bank_name: "BDO" })).toEqual(["bank_account_name", "bank_account_number"]);
  });
  test("a wrong number is refused", () => expect(errorsFor({ gcash_name: "Ana", gcash_number: "12345" })).toEqual(["gcash_number"]));
});

describe("booking rules", () => {
  const base = { fee_type: "fixed", fixed_fee: "500", percent_fee: "20", hold_hours: "12", cancel_rule: "non_refundable", cancel_hours: "", deposit: "no", usual_deposit: "" };
  const check = (change: Partial<typeof base>) => rulesSchema.safeParse({ ...base, ...change });

  test("reservation fee", () => {
    expect(check({ fixed_fee: "1,500" }).data).toMatchObject({ fixed_fee: 1500, hold_hours: 12, cancel_hours: null });
    for (const fixed_fee of ["", "0", "-5", "abc", "10.5"]) expect(check({ fixed_fee }).success).toBe(false);
    expect(check({ fee_type: "percent", percent_fee: "101" }).success).toBe(false);
    // the amount of the other choice doesn't matter
    expect(check({ fee_type: "percent", fixed_fee: "" }).data).toMatchObject({ percent_fee: 20 });
  });
  test("refund hours are needed only when refunds are allowed", () => {
    expect(check({ cancel_rule: "refundable_before" }).success).toBe(false);
    expect(check({ cancel_rule: "refundable_before", cancel_hours: "24" }).data).toMatchObject({ cancel_hours: 24 });
    expect(check({ cancel_hours: "24" }).data).toMatchObject({ cancel_hours: null });
  });
  test("the deposit amount is needed only when the shop asks for one", () => {
    expect(check({ usual_deposit: "3000" }).data).toMatchObject({ usual_deposit: null });
    expect(check({ deposit: "yes", usual_deposit: "₱3,000" }).data).toMatchObject({ usual_deposit: 3000 });
    for (const usual_deposit of ["", "0", "abc"]) expect(check({ deposit: "yes", usual_deposit }).success).toBe(false);
  });
  test("every mistake is reported at once", () =>
    expect(check({ fixed_fee: "0", hold_hours: "0" }).error?.issues.map((i) => i.path[0]).sort()).toEqual(["fixed_fee", "hold_hours"]));
});

test("a file is judged by its content", () => {
  expect(pictureType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpg");
  expect(pictureType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  expect(pictureType(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("webp");
});

test("the team count includes waiting invites, like the plan's limit", () => {
  expect(teamCount(1, 5, 0)).toBe("1 of 5 places used");
  expect(teamCount(1, 5, 1)).toBe("2 of 5 places used");
  expect(teamCount(1, 1, 0)).toBe("1 of 1 place used");
  expect(teamCount(1, null, 2)).toBe("1 person");
  expect(teamCount(2, 5)).toBe("2 people"); // members can't see invites
});
