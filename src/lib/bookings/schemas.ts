import { z } from "zod";
import { methods } from "../booking/money";
import { wholeNumber } from "../rules";

const reason = z.string().trim().min(3, "Enter a short reason.").max(200, "Use 200 characters or fewer.");
const how = z.enum(Object.keys(methods) as [keyof typeof methods], "Choose one.");
const amount = (least: number) => wholeNumber(least, 10_000_000, "Enter an amount.");

export const rejectSchema = z.object({ reason });
export const paidSchema = z.object({ how });
export const cancelSchema = z.object({ reason, fee: z.enum(["back", "keep", "none"], "Choose one.") });
export const paymentSchema = z.object({ how, amount: amount(1) });

// Both kinds send the same boxes. They only count when a part is kept.
export const depositSchema = z.discriminatedUnion("back", [
  z.object({
    back: z.literal("all"),
    how,
    kept: z.string().transform(() => 0),
    reason: z.string().transform(() => undefined),
  }),
  z.object({ back: z.literal("part"), how, kept: amount(1), reason }),
]);
