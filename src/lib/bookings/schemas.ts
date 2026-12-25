import { z } from "zod";
import { methods } from "../booking/money";
import { wholeNumber } from "../rules";

const reason = z.string().trim().min(3, "Enter a short reason.").max(200, "Use 200 characters or fewer.");
const how = z.enum(Object.keys(methods) as [keyof typeof methods], "Choose one.");
/** The money can also come later. Then nothing is recorded yet. */
const howOrLater = z.union([how, z.literal("later").transform(() => undefined)], "Choose one.");
const amount = (least: number) => wholeNumber(least, 10_000_000, "Enter an amount.");

export const rejectSchema = z.object({ reason });
export const paidSchema = z.object({ how });
export const cancelSchema = z.object({ reason, fee: z.enum(["back", "keep", "none"], "Choose one.") });
export const paymentSchema = z.object({ how, amount: amount(1) });

// Both kinds send the same boxes. They only count when a part is kept.
const nothingKept = { kept: z.string().transform(() => 0), reason: z.string().transform(() => undefined) };
const deposit = [
  z.object({ back: z.literal("all"), how, ...nothingKept }),
  z.object({ back: z.literal("part"), how, kept: amount(1), reason }),
] as const;
export const depositSchema = z.discriminatedUnion("back", deposit, "Choose one.");

/** The amounts on the screen. If they aren't right anymore, nothing is recorded. */
const seen = { paid_amount: z.coerce.number(), deposit_amount: z.coerce.number() };
export const pickupSchema = z.object({ paid: howOrLater, deposit: howOrLater, ...seen });
export const returnSchema = z.intersection(
  z.object({ paid: howOrLater, ...seen }),
  z.discriminatedUnion(
    "back",
    [...deposit, z.object({ back: z.literal("later"), how: z.string().transform(() => undefined), ...nothingKept })],
    "Choose one.",
  ),
);
export const noteSchema = z.object({ note: z.string().trim().max(1000, "Use 1,000 characters or fewer.") });
