import { z } from "zod";
import { optional, wholeNumber } from "../rules";
import { detailsSchema } from "../shop/schemas";

/** How a shop can pay RentaKo outside PayMongo. */
export const byHand = { gcash: "GCash", maya: "Maya", bank: "Bank", cash: "Cash" };
export const trialDays = [7, 14, 30] as const;

const shop = z.uuid();
export const shopSchema = z.object({ shop });
export const trialSchema = z.object({ shop, days: z.enum(trialDays.map(String), "Choose one.").transform(Number) });
export const foundingSchema = z.object({
  shop,
  plan: z.string().min(1, "Choose a plan.").max(20),
  price: wholeNumber(20, 100_000, "Enter a price of ₱20 or more."),
});
export const lockSchema = z.object({
  shop,
  reason: z.string().trim().min(3, "Enter a short reason.").max(200, "Use 200 characters or fewer."),
});
export const contactSchema = z.object({
  messenger: detailsSchema.shape.messenger,
  email: optional(z.email("Enter a valid email address.").max(254, "Enter a valid email address.")),
  company: optional(z.string().min(2, "Too short.").max(120, "Use 120 characters or fewer.")),
  address: optional(z.string().min(5, "Enter the whole address.").max(200, "Use 200 characters or fewer.")),
});
const money = {
  shop,
  how: z.enum(Object.keys(byHand) as [keyof typeof byHand], "Choose one."),
  reference: z.string().trim().max(60, "Use 60 characters or fewer."),
};
export const paidSchema = z.object(money);
export const recordSchema = z.object({
  ...money,
  plan: z.string().min(1).max(20),
  cycle: z.enum(["monthly", "annual"]),
  extra: z.coerce.number().int().min(0).max(200),
  seen: z.coerce.number().positive(),
});
