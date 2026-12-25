import { z } from "zod";
import { optional, optionalMobile, wholeNumber, words } from "../rules";
import { isColor, isTooLight } from "./look";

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

const optionalWords = optional(z.string().min(2, "Too short.").max(80, "Use 80 characters or fewer."));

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
const deposit = z.discriminatedUnion("deposit", [
  z.object({ deposit: z.literal("no"), usual_deposit: z.string().transform(() => null) }),
  z.object({
    deposit: z.literal("yes"),
    usual_deposit: wholeNumber(1, 1_000_000, "Enter an amount from ₱1 to ₱1,000,000."),
  }),
]);
export const rulesSchema = fee.and(hold).and(cancelling).and(deposit);

/** Empty: RentaKo's color, or for the button the same as the main color. */
const color = optional(
  z
    .string()
    .toLowerCase()
    .refine(isColor, "Choose a color.")
    .refine((value) => !isColor(value) || !isTooLight(value), "This color is hard to see on white. Choose a darker one."),
);
export const colorsSchema = z.object({ brand_color: color, brand_button_color: color });

export const branchSchema = z.object({
  name: z.string().trim().min(2, "Enter the branch's name.").max(60, "Use 60 characters or fewer."),
  address: optional(z.string().min(3, "Too short.").max(200, "Use 200 characters or fewer.")),
});

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
});

export const pictureKinds = ["logo_url", "gcash_qr_url", "maya_qr_url"] as const;
export type PictureKind = (typeof pictureKinds)[number];
