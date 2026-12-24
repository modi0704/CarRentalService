import { z } from "zod";

/** "Niño's Car Rental" becomes "ninos-car-rental". */
export const toSlug = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-+|-+$/g, "");

/**
 * Turns whatever the owner pastes (page link, m.me link or page name) into a
 * Messenger link. Returns null if we can't tell which page it is.
 */
export function toMessengerLink(input: string) {
  const typed = input.trim().replace(/^https?:\/\//i, "").replace(/^@/, "");
  const link = typed.match(/^(?:(?:www|m|web)\.)?(?:facebook\.com|fb\.com|messenger\.com|m\.me)\/(.+)$/i);
  const path = link ? link[1].replace(/^t\//i, "") : typed;
  const byNumber =
    path.match(/^profile\.php\?(?:.*&)?id=(\d+)/i) ?? path.match(/^(?:people\/[^/]+\/|p\/(?:[^/?]*-)?)(\d+)/i);
  // Page names have no slashes. "share/1AbC" and links to other sites do.
  const page = byNumber?.[1] ?? (link ? path.replace(/\/?(?:[?#].*)?$/, "") : path);
  if (!/^[a-z0-9.]{2,80}$/i.test(page) || /\.(com|ph|net|me)$/i.test(page)) return null;
  return `https://m.me/${page}`;
}

/** "+63 917 123 4567" becomes "09171234567". */
export const toMobile = (input: string) => input.replace(/[\s()-]/g, "").replace(/^(\+?63)(?=9)/, "0");

const optional = (schema: z.ZodType<string, string>) =>
  z
    .string()
    .trim()
    .transform((value) => value || null)
    .pipe(schema.nullable());

const words = (empty: string) => z.string().trim().min(2, empty).max(80, "Use 80 characters or fewer.");
const optionalWords = optional(z.string().min(2, "Too short.").max(80, "Use 80 characters or fewer."));
const optionalMobile = z
  .string()
  .transform((value) => toMobile(value) || null)
  .pipe(z.string().regex(/^09\d{9}$/, "Enter an 11-digit mobile number.").nullable());

const wholeNumber = (min: number, max: number, message: string) =>
  z
    .string()
    .transform((value) => Number(value.replace(/[,\s]/g, "") || NaN))
    .pipe(z.number(message).int("Use a whole number.").min(min, message).max(max, message));

const shopName = words("Enter your shop's name.");
const city = words("Enter your city.");
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 letters.")
  .max(40, "Use 40 characters or fewer.")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use only letters, numbers and dashes, such as juan-car-rental.");

export const createShopSchema = z.preprocess(
  // Left empty, the link comes from the shop's name.
  (typed: { name: string; slug: string; city: string }) => ({ ...typed, slug: typed.slug || toSlug(typed.name) }),
  z.object({ name: shopName, slug, city }),
);

export const detailsSchema = z.object({
  name: shopName,
  slug,
  city,
  messenger: z
    .string()
    .trim()
    .transform((value, ctx) => {
      if (!value) return null;
      const link = toMessengerLink(value);
      if (!link) ctx.addIssue("Enter your page's name or link, such as m.me/yourshop.");
      return link;
    }),
});

export const paymentsSchema = z
  .object({
    gcash_name: optionalWords,
    gcash_number: optionalMobile,
    maya_name: optionalWords,
    maya_number: optionalMobile,
    bank_name: optionalWords,
    bank_account_name: optionalWords,
    bank_account_number: optional(
      z.string().regex(/^\d[\d -]{4,28}\d$/, "Enter the account number, digits only."),
    ),
  })
  .superRefine((v, ctx) => {
    const need = (path: keyof typeof v, message: string) => {
      if (!v[path]) ctx.addIssue({ code: "custom", path: [path], message });
    };
    for (const wallet of ["gcash", "maya"] as const) {
      if (!v[`${wallet}_name`] && !v[`${wallet}_number`]) continue;
      need(`${wallet}_name`, "Enter the name on the account.");
      need(`${wallet}_number`, "Enter an 11-digit mobile number.");
    }
    if (v.bank_name || v.bank_account_name || v.bank_account_number) {
      need("bank_name", "Enter the bank's name.");
      need("bank_account_name", "Enter the name on the account.");
      need("bank_account_number", "Enter the account number.");
    }
  });

// Both amounts are always sent. Only the one that belongs to the choice counts.
const fee = z.discriminatedUnion("fee_type", [
  z.object({
    fee_type: z.literal("fixed"),
    fixed_fee: wholeNumber(1, 100_000, "Enter an amount from ₱1 to ₱100,000."),
  }),
  z.object({ fee_type: z.literal("percent"), percent_fee: wholeNumber(1, 100, "Enter a number from 1 to 100.") }),
]);
const hold = z.object({ hold_hours: wholeNumber(1, 168, "Enter 1 to 168 hours. 168 hours is 7 days.") });
const cancelling = z.discriminatedUnion("cancel_rule", [
  z.object({ cancel_rule: z.literal("non_refundable"), cancel_hours: z.string().transform(() => null) }),
  z.object({
    cancel_rule: z.literal("refundable_before"),
    cancel_hours: wholeNumber(1, 720, "Enter 1 to 720 hours. 720 hours is 30 days."),
  }),
]);
export const rulesSchema = fee.and(hold).and(cancelling);

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
});

export const pictureKinds = ["logo_url", "gcash_qr_url", "maya_qr_url"] as const;
export type PictureKind = (typeof pictureKinds)[number];

/** Looks at the file itself, not its name. */
export function pictureType(bytes: Uint8Array) {
  const starts = (...head: number[]) => head.every((byte, i) => bytes[i] === byte);
  if (starts(0xff, 0xd8, 0xff)) return "jpg";
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "png";
  if (starts(0x52, 0x49, 0x46, 0x46) && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return "webp";
  return null;
}
